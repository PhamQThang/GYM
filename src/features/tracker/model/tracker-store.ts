import { create } from 'zustand';
import {
  createNutritionSlice,
  expirePlannedMeals,
  type NutritionState
} from '../../nutrition/model/nutrition-slice';
import {
  createWeightSlice,
  type WeightState
} from '../../progress/model/weight-slice';
import { getEnglishExerciseName } from '../../workout/model/exercise-names';
import {
  createWorkoutSlice,
  type WorkoutState
} from '../../workout/model/workout-slice';
import type { User } from './types';
import {
  EXERCISE_CATALOG,
  SEED_PROGRAM,
  SEED_WORKOUT_DAYS,
  SEED_WORKOUT_EXERCISES,
  SEED_FOODS,
  SEED_MEAL_TEMPLATES
} from './seed';
import { toLocalDateKey } from './analytics';

const MOCK_USER: User = {
  id: 'u-1',
  name: 'Quang Nguyen',
  height: 175,
  current_weight: 65.0,
  target_weight: 70.0,
  goal_type: 'Maintenance',
  target_calories: 3000,
  target_protein: 200,
  target_carbs: 350,
  target_fat: 85,
  weight_unit: 'kg',
  energy_unit: 'kcal',
  soundEnabled: true
};

export interface TrackerEditorState
  extends WorkoutState, NutritionState, WeightState {
  user: User;
  updateUser: (updates: Partial<User>) => void;
  importState: (candidateState: Partial<PersistedAppData>) => void;
}

export const PERSISTED_DATA_KEYS = [
  'user',
  'exercises',
  'programs',
  'activeProgramId',
  'workoutDays',
  'workoutExercises',
  'workoutScheduleOverrides',
  'foods',
  'mealTemplates',
  'meals',
  'mealItems',
  'nutritionPlan',
  'weightLogs',
  'waterLogs',
  'workoutHistory',
  'setHistory',
  'activeSession',
  'activeSets',
  'restTimerActive',
  'restTimerSeconds',
  'restTimerEndsAt'
] as const satisfies readonly (keyof TrackerEditorState)[];

export type PersistedAppData = Pick<
  TrackerEditorState,
  (typeof PERSISTED_DATA_KEYS)[number]
>;

// Both hydration and import must preserve the live store's methods.
function pickPersistedData(candidate: unknown): Partial<PersistedAppData> {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate))
    return {};
  const data: Partial<PersistedAppData> = Object.fromEntries(
    PERSISTED_DATA_KEYS.filter((key) => Object.hasOwn(candidate, key)).map(
      (key) => [key, (candidate as Record<string, unknown>)[key]]
    )
  );
  if (Array.isArray(data.exercises)) {
    data.exercises = data.exercises.map((exercise) => {
      const name = getEnglishExerciseName(exercise.id, exercise.name);
      return name === exercise.name ? exercise : { ...exercise, name };
    });
  }
  return data;
}

export const useTrackerStore = create<TrackerEditorState>()(
  (set, get, store) => ({
    user: MOCK_USER,
    ...createWorkoutSlice(set, get, store),
    ...createNutritionSlice(set, get, store),
    ...createWeightSlice(set, get, store),

    updateUser: (updates) =>
      set((state) => ({ user: { ...state.user, ...updates } })),
    importState: (candidateState) => {
      const data = pickPersistedData(candidateState);
      if (Array.isArray(data.exercises)) {
        data.exercises = syncSeedCollection(
          data.exercises,
          EXERCISE_CATALOG
        ).data;
      }
      if (Array.isArray(data.meals))
        data.meals = expirePlannedMeals(data.meals);
      set(data);
    }
  })
);

function syncSeedCollection<
  T extends { id: string; is_system?: boolean; is_modified?: boolean }
>(persistedList: T[], seedList: T[]): { updated: boolean; data: T[] } {
  const byId = new Map(persistedList.map((item) => [item.id, item]));
  let updated = false;
  const data = seedList.map((seed) => {
    const existing = byId.get(seed.id);
    byId.delete(seed.id);
    if (
      existing &&
      (existing.is_system !== true || existing.is_modified !== false)
    )
      return existing;
    if (!existing || JSON.stringify(existing) !== JSON.stringify(seed))
      updated = true;
    return { ...seed };
  });
  data.push(...byId.values());
  return updated || data.length !== persistedList.length
    ? { updated: true, data }
    : { updated: false, data: persistedList };
}

function syncSeedData(state: TrackerEditorState): Partial<TrackerEditorState> {
  const ex = syncSeedCollection(state.exercises, EXERCISE_CATALOG);
  const prog = syncSeedCollection(state.programs, [SEED_PROGRAM]);
  const days = syncSeedCollection(state.workoutDays, SEED_WORKOUT_DAYS);
  const we = syncSeedCollection(state.workoutExercises, SEED_WORKOUT_EXERCISES);
  const foods = syncSeedCollection(state.foods, SEED_FOODS);
  const mt = syncSeedCollection(state.mealTemplates, SEED_MEAL_TEMPLATES);

  const hasUpdate =
    ex.updated ||
    prog.updated ||
    days.updated ||
    we.updated ||
    foods.updated ||
    mt.updated;

  if (!hasUpdate) return {};

  return {
    ...(ex.updated && { exercises: ex.data }),
    ...(prog.updated && { programs: prog.data }),
    ...(days.updated && { workoutDays: days.data }),
    ...(we.updated && { workoutExercises: we.data }),
    ...(foods.updated && { foods: foods.data }),
    ...(mt.updated && { mealTemplates: mt.data })
  };
}

export function readLegacyTrackerState(snapshot: string): PersistedAppData {
  const { version = 0, state } = JSON.parse(snapshot);
  if (
    !Number.isInteger(version) ||
    version < 0 ||
    version > 4 ||
    !state?.user
  ) {
    throw new Error('Bản dữ liệu trên trình duyệt không hợp lệ.');
  }
  const merged = {
    ...useTrackerStore.getInitialState(),
    ...migratePersistedState(state, version)
  };
  return {
    ...merged,
    ...syncSeedData(merged),
    meals: expirePlannedMeals(merged.meals)
  };
}

function migratePersistedState(
  raw: unknown,
  version: number
): Partial<PersistedAppData> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const data: Record<string, unknown> = structuredClone(raw) as Record<
    string,
    unknown
  >;
  const today = toLocalDateKey(new Date());
  if (version === 0 && data.user && typeof data.user === 'object') {
    const user = data.user as Record<string, unknown>;
    user.height ??= 175;
    user.goal_type ??= 'Maintenance';
    user.weight_unit ??= 'kg';
    user.energy_unit ??= 'kcal';
  }
  if (version < 2 && Array.isArray(data.meals)) {
    const templates = new Map<string, Record<string, unknown>>();
    if (Array.isArray(data.mealTemplates)) {
      for (const template of data.mealTemplates as Record<string, unknown>[]) {
        templates.set(String(template.id), template);
      }
    }
    data.meals = (data.meals as Record<string, unknown>[]).map((meal) => {
      if (meal.date !== undefined && meal.template_id !== undefined)
        return meal;
      const templateId = `mt-${meal.id}`;
      if (!templates.has(templateId)) {
        templates.set(templateId, {
          id: templateId,
          user_id: meal.user_id,
          name: meal.name,
          scheduled_time: meal.scheduled_time,
          description: meal.description,
          is_system: false,
          is_modified: true
        });
      }
      return {
        ...meal,
        date: meal.date ?? today,
        template_id: meal.template_id ?? templateId
      };
    });
    data.mealTemplates = [...templates.values()];
  }
  if (version < 3 && typeof data.dailyWater === 'number') {
    const logs =
      data.waterLogs && typeof data.waterLogs === 'object'
        ? (data.waterLogs as Record<string, number>)
        : {};
    data.waterLogs = { ...logs, [today]: logs[today] ?? data.dailyWater };
  }
  if (version < 4) {
    const catalogs = {
      exercises: EXERCISE_CATALOG,
      programs: [SEED_PROGRAM],
      workoutDays: SEED_WORKOUT_DAYS,
      workoutExercises: SEED_WORKOUT_EXERCISES,
      foods: SEED_FOODS,
      mealTemplates: SEED_MEAL_TEMPLATES
    };
    for (const [key, seeds] of Object.entries(catalogs)) {
      const items = data[key];
      if (!Array.isArray(items)) continue;
      const seedIds = new Set(seeds.map((item) => item.id));
      data[key] = (items as Record<string, unknown>[]).map((item) => ({
        ...item,
        is_system:
          typeof item.is_system === 'boolean'
            ? item.is_system
            : seedIds.has(String(item.id)),
        // Missing metadata cannot prove an old item was never customized.
        is_modified:
          typeof item.is_modified === 'boolean' ? item.is_modified : true
      }));
    }
    if (data.foods === undefined) data.foods = structuredClone(SEED_FOODS);
  }
  return pickPersistedData(data);
}
