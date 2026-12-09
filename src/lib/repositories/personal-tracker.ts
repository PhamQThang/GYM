import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '../database.types';
import { createBackupPayload, validateImportPayload } from '../data-management';
import { EXERCISE_CATALOG, SEED_FOODS, SEED_MEAL_TEMPLATES } from '../seed';
import type { PersistedAppData } from '../store';

type Api = SupabaseClient<Database>;
export type PersonalTrackerBackup = ReturnType<typeof createBackupPayload>;
export type PersonalTrackerWorkspace = 'personal' | 'demo';
const tables = {
  personal: 'personal_tracker_states',
  demo: 'personal_tracker_demo_states',
} as const;

export class PersonalTrackerConflict extends Error {}

export function createEmptyPersonalTracker(owner: string, name: string): PersistedAppData {
  return {
    user: {
      id: owner, name: name.trim() || 'Người tập', current_weight: 0, target_weight: 0,
      target_calories: 0, target_protein: 0, target_carbs: 0, target_fat: 0,
      weight_unit: 'kg', energy_unit: 'kcal', soundEnabled: true,
    },
    exercises: EXERCISE_CATALOG,
    programs: [],
    activeProgramId: null,
    workoutDays: [],
    workoutExercises: [],
    workoutScheduleOverrides: [],
    foods: SEED_FOODS,
    mealTemplates: SEED_MEAL_TEMPLATES.map(template => ({ ...template, user_id: owner })),
    meals: [],
    mealItems: [],
    weightLogs: [],
    waterLogs: {},
    workoutHistory: [],
    setHistory: [],
    activeSession: null,
    activeSets: [],
    restTimerActive: false,
    restTimerSeconds: 90,
    restTimerEndsAt: null,
  };
}

export function readPersonalTrackerBackup(value: unknown) {
  const result = validateImportPayload(JSON.stringify(value));
  if (!result.success) throw new Error('Bản dữ liệu tracker không hợp lệ.');
  return result.data;
}

async function loadPersonalTracker(api: Api, owner: string, signal: AbortSignal, workspace: PersonalTrackerWorkspace) {
  const { data, error } = await api.from(tables[workspace])
    .select('payload,revision').eq('owner_id', owner).abortSignal(signal).maybeSingle();
  if (error) throw new Error('Không tải được dữ liệu từ Supabase.');
  return data;
}

export async function openPersonalTracker(
  api: Api, owner: string, name: string, signal: AbortSignal, workspace: PersonalTrackerWorkspace = 'personal',
) {
  const current = await loadPersonalTracker(api, owner, signal, workspace);
  if (current || signal.aborted) return current;

  const backup = createBackupPayload(createEmptyPersonalTracker(owner, name));
  try {
    const revision = await savePersonalTracker(api, owner, backup, null, signal, workspace);
    return { payload: backup, revision };
  } catch (cause) {
    if (!(cause instanceof PersonalTrackerConflict) || signal.aborted) throw cause;
    // A different tab can initialize the same account between the read and insert.
    return loadPersonalTracker(api, owner, signal, workspace);
  }
}

export async function savePersonalTracker(
  api: Api, owner: string, backup: PersonalTrackerBackup, revision: number | null, signal?: AbortSignal,
  workspace: PersonalTrackerWorkspace = 'personal',
) {
  const payload = JSON.parse(JSON.stringify(backup)) as Json;
  const request = revision === null
    ? api.from(tables[workspace]).insert({ owner_id: owner, payload })
    : api.from(tables[workspace]).update({ payload }).eq('owner_id', owner).eq('revision', revision);
  const result = request.select('revision');
  if (signal) result.abortSignal(signal);
  const { data, error } = await result.maybeSingle();
  if (error?.code === '23505' || (!error && !data)) throw new PersonalTrackerConflict();
  if (error || !data) throw new Error('Không lưu được dữ liệu lên Supabase.');
  return data.revision;
}
