import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '../../../shared/api/database.types';
import {
  assignTrackerOwner,
  compactBackupPayload,
  createBackupPayload,
  validateImportPayload
} from '../model/data-management';
import {
  EXERCISE_CATALOG,
  SEED_FOODS,
  SEED_MEAL_TEMPLATES
} from '../model/seed';
import type { PersistedAppData } from '../model/tracker-store';
import { emptyNutritionPlan } from '../../nutrition/model/meal-planning';

type Api = SupabaseClient<Database>;
export type PersonalTrackerBackup = ReturnType<typeof createBackupPayload>;

export class PersonalTrackerConflict extends Error {}

export function createEmptyPersonalTracker(
  owner: string,
  name: string
): PersistedAppData {
  return {
    user: {
      id: owner,
      name: name.trim() || 'Người tập',
      current_weight: 0,
      target_weight: 0,
      target_calories: 0,
      target_protein: 0,
      target_carbs: 0,
      target_fat: 0,
      weight_unit: 'kg',
      energy_unit: 'kcal',
      soundEnabled: true
    },
    exercises: EXERCISE_CATALOG,
    programs: [],
    activeProgramId: null,
    workoutDays: [],
    workoutExercises: [],
    workoutScheduleOverrides: [],
    foods: SEED_FOODS,
    mealTemplates: SEED_MEAL_TEMPLATES.map((template) => ({
      ...template,
      user_id: owner
    })),
    meals: [],
    mealItems: [],
    nutritionPlan: emptyNutritionPlan(),
    weightLogs: [],
    waterLogs: {},
    workoutHistory: [],
    setHistory: [],
    activeSession: null,
    activeSets: [],
    restTimerActive: false,
    restTimerSeconds: 90,
    restTimerEndsAt: null
  };
}

export function readPersonalTrackerBackup(value: unknown, owner: string) {
  const result = validateImportPayload(JSON.stringify(value));
  if (!result.success) throw new Error('Bản dữ liệu tracker không hợp lệ.');
  return assignTrackerOwner(result.data, owner);
}

async function loadPersonalTracker(
  api: Api,
  owner: string,
  signal: AbortSignal
) {
  const { data, error } = await api
    .from('personal_tracker_states')
    .select('payload,revision')
    .eq('owner_id', owner)
    .abortSignal(signal)
    .maybeSingle();
  if (error) throw new Error('Không tải được dữ liệu từ Supabase.');
  return data;
}

export async function openPersonalTracker(
  api: Api,
  owner: string,
  name: string,
  signal: AbortSignal
) {
  const current = await loadPersonalTracker(api, owner, signal);
  if (current || signal.aborted) return current;

  const backup = createBackupPayload(createEmptyPersonalTracker(owner, name));
  try {
    const revision = await savePersonalTracker(
      api,
      owner,
      backup,
      null,
      signal
    );
    return { payload: backup, revision };
  } catch (cause) {
    if (!(cause instanceof PersonalTrackerConflict) || signal.aborted)
      throw cause;
    // A different tab can initialize the same account between the read and insert.
    return loadPersonalTracker(api, owner, signal);
  }
}

export async function savePersonalTracker(
  api: Api,
  owner: string,
  backup: PersonalTrackerBackup,
  revision: number | null,
  signal?: AbortSignal
) {
  const payload = JSON.parse(
    JSON.stringify(compactBackupPayload(backup))
  ) as Json;
  const request =
    revision === null
      ? api.from('personal_tracker_states').insert({ owner_id: owner, payload })
      : api
          .from('personal_tracker_states')
          .update({ payload })
          .eq('owner_id', owner)
          .eq('revision', revision);
  const result = request.select('revision');
  if (signal) result.abortSignal(signal);
  const { data, error } = await result.maybeSingle();
  if (error?.code === '23505' || (!error && !data))
    throw new PersonalTrackerConflict();
  if (error || !data) throw new Error('Không lưu được dữ liệu lên Supabase.');
  return data.revision;
}
