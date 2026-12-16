import { replaceEqualDeep } from '@tanstack/react-query';
import {
  useTrackerStore,
  PERSISTED_DATA_KEYS,
  readLegacyTrackerState,
  type PersistedAppData
} from './tracker-store';
import { isValidProgressionIncrement } from '../../workout/model/workout-validation';
import {
  getSessionExerciseId,
  getWorkoutSetExerciseId
} from '../../workout/model/workout-plans';
import {
  EXERCISE_CATALOG,
  SEED_FOODS,
  SEED_MEAL_TEMPLATES,
  SEED_PROGRAM,
  SEED_WORKOUT_DAYS,
  SEED_WORKOUT_EXERCISES
} from './seed';
import {
  emptyNutritionPlan,
  freePortionUnits,
  isGram,
  macroKeys
} from '../../nutrition/model/meal-planning';

// Constants
const APP_IDENTIFIER = 'PULSE';
export const FALLBACK_TRACKER_NAME = 'Người tập';

/** Deliberately select data fields even when the caller passes the whole store. */
export function createBackupPayload(state: PersistedAppData) {
  const data = Object.fromEntries(
    PERSISTED_DATA_KEYS.map((key) => [key, state[key]])
  ) as PersistedAppData;
  if (data.user?.name === '') {
    data.user = { ...data.user, name: FALLBACK_TRACKER_NAME };
  }
  const plan = state.nutritionPlan;
  const needsV2 =
    plan.setup ||
    plan.portions.length ||
    Object.keys(plan.days).length ||
    state.mealItems.some((item) => item.confirmation_id) ||
    state.meals.some(
      (meal) => meal.status === 'SKIPPED' || meal.status === 'MISSING'
    );
  return {
    app: APP_IDENTIFIER,
    schema_version: needsV2 ? 2 : 1,
    exported_at: new Date().toISOString(),
    data
  };
}

export function exportData() {
  const payload = createBackupPayload(useTrackerStore.getState());

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json'
  });
  const url = URL.createObjectURL(blob);
  const dateStr = (() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`;
  })();
  const a = document.createElement('a');
  a.href = url;
  a.download = `PULSE_backup_${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportWeightCSV(logs: { date: string; weight: number }[]) {
  if (!logs.length) return;
  const header = 'Date,Weight (kg)\n';
  const rows = logs
    .map((l) => {
      const dateE = `"${l.date.replace(/"/g, '""')}"`;
      const weightE = `"${String(l.weight).replace(/"/g, '""')}"`;
      return `${dateE},${weightE}`;
    })
    .join('\n');
  const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const d = new Date();
  const yList = String(d.getFullYear());
  const mList = String(d.getMonth() + 1).padStart(2, '0');
  const dList = String(d.getDate()).padStart(2, '0');
  const dateStr = `${yList}-${mList}-${dList}`;
  const a = document.createElement('a');
  a.href = url;
  a.download = `PULSE_Weight_${dateStr}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Validation builds fresh objects: untrusted JSON never becomes store state directly.
type JsonObject = Record<string, unknown>;
type Rule = (value: unknown, path: string) => unknown;
const fail = (path: string): never => {
  throw new Error(`Dữ liệu sao lưu không hợp lệ: ${path}.`);
};
function object(value: unknown, path: string): JsonObject {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    fail(path);
  return value as JsonObject;
}
const text: Rule = (v, p) => (typeof v === 'string' ? v : fail(p));
const id: Rule = (v, p) =>
  typeof v === 'string' && v.trim().length > 0 ? v : fail(p);
const number: Rule = (v, p) =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fail(p);
const integer: Rule = (v, p) => {
  number(v, p);
  return Number.isSafeInteger(v) ? v : fail(p);
};
const positiveInteger: Rule = (v, p) => {
  integer(v, p);
  return (v as number) > 0 ? v : fail(p);
};
const progressionIncrement: Rule = (v, p) =>
  isValidProgressionIncrement(v) ? v : fail(p);
const boolean: Rule = (v, p) => (typeof v === 'boolean' ? v : fail(p));
const optional =
  (rule: Rule): Rule =>
  (v, p) =>
    v === undefined ? undefined : rule(v, p);
const nullable =
  (rule: Rule): Rule =>
  (v, p) =>
    v === null ? null : rule(v, p);
const oneOf =
  (...values: string[]): Rule =>
  (v, p) =>
    typeof v === 'string' && values.includes(v) ? v : fail(p);
// Existing seed backups include a Vietnamese period label and a display description.
// Keep those labels while validating their clock portion; new plain times use 24h.
const scheduledTime: Rule = (v, p) => {
  if (typeof v !== 'string') return fail(p);
  const clock = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
  const legacy =
    /^(?:0[1-9]|1[0-2]):[0-5]\d (?:Sáng|Trưa|Chiều|Tối)(?: • .+)?$/;
  return clock.test(v) || legacy.test(v) ? v : fail(p);
};
const date: Rule = (v, p) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail(p);
  const parsed = new Date(`${v as string}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === v
    ? v
    : fail(p);
};
const timestamp: Rule = (v, p) => {
  if (
    typeof v !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(
      v
    )
  )
    fail(p);
  date((v as string).slice(0, 10), p);
  return Number.isFinite(Date.parse(v as string)) ? v : fail(p);
};
const strings: Rule = (v, p) => {
  if (!Array.isArray(v)) fail(p);
  return (v as unknown[]).map((entry, i) => text(entry, `${p}[${i}]`));
};
const idMap: Rule = (value, path) =>
  Object.fromEntries(
    Object.entries(object(value, path)).map(([key, entry]) => [
      id(key, path),
      id(entry, `${path}.${key}`)
    ])
  );
const setCountMap: Rule = (value, path) =>
  Object.fromEntries(
    Object.entries(object(value, path)).map(([key, entry]) => [
      id(key, path),
      positiveInteger(entry, `${path}.${key}`)
    ])
  );
const flags = { is_system: boolean, is_modified: boolean };
const schema =
  (fields: Record<string, Rule>): Rule =>
  (v, p) => {
    const input = object(v, p);
    return Object.fromEntries(
      Object.entries(fields).flatMap(([key, rule]) => {
        const value = rule(input[key], `${p}.${key}`);
        return value === undefined ? [] : [[key, value]];
      })
    );
  };
const macroSchema = schema({
  calories: number,
  protein: number,
  carbs: number,
  fat: number
});
const availableMacroSchema = schema({
  calories: nullable(number),
  protein: nullable(number),
  carbs: nullable(number),
  fat: nullable(number)
});
const grams: Rule = (v, p) =>
  typeof v === 'number' && isGram(v) ? v : fail(p);
const basisSchema = schema({
  id,
  name: id,
  grams,
  macros: availableMacroSchema,
  estimated: optional(boolean)
});
const portionSchema = schema({
  id,
  originMealId: id,
  food: basisSchema,
  units: positiveInteger,
  removed: integer,
  countLabel: optional(text),
  allocations: (v, p) =>
    list(v, schema({ mealId: id, units: positiveInteger }), p)
});
const prepSchema = schema({
  reference: nullable(macroSchema),
  meals: (v, p) =>
    list(
      v,
      schema({
        name: id,
        time: scheduledTime,
        lines: (lines, path) =>
          list(
            lines,
            schema({
              food: basisSchema,
              units: positiveInteger,
              countLabel: optional(text)
            }),
            path
          )
      }),
      p
    )
});
const nutritionPlanSchema = schema({
  setup: nullable(prepSchema),
  portions: (v, p) => collection(v, portionSchema, p),
  days: (v, p) =>
    Object.fromEntries(
      Object.entries(object(v, p)).map(([key, value]) => [
        date(key, p),
        availableMacroSchema(value, p + '.' + key)
      ])
    )
});
const userSchema = schema({
  id,
  name: id,
  height: optional(number),
  current_weight: number,
  target_weight: number,
  goal_type: optional(oneOf('Lean Bulk', 'Cut', 'Maintenance')),
  target_calories: number,
  target_protein: number,
  target_carbs: number,
  target_fat: number,
  weight_unit: optional(oneOf('kg', 'lbs')),
  energy_unit: optional(oneOf('kcal', 'kJ')),
  soundEnabled: optional(boolean)
});
const sessionSchema = schema({
  id,
  user_id: id,
  workout_day_id: id,
  start_time: timestamp,
  end_time: optional(timestamp),
  status: oneOf('IN_PROGRESS', 'REVIEWING', 'COMPLETED'),
  total_volume: number,
  workout_day_name: optional(id),
  loaded_planned_exercises: optional(strings),
  exercise_substitutions: optional(idMap),
  planned_set_counts: optional(setCountMap)
});
const setSchema = schema({
  id,
  session_id: id,
  workout_exercise_id: id,
  set_number: positiveInteger,
  weight: number,
  exercise_id: optional(id),
  reps: integer,
  is_extra: optional(boolean),
  is_pr: optional(boolean),
  status: oneOf('PLANNED', 'COMPLETED', 'SKIPPED')
});
const collectionSchemas = {
  exercises: schema({
    id,
    name: id,
    primary_muscle: text,
    secondary_muscles: strings,
    type: text,
    equipment: optional(text),
    instructions: optional(text),
    is_custom: optional(boolean),
    is_active: optional(boolean),
    ...flags
  }),
  programs: schema({
    id,
    name: id,
    phase: text,
    description: text,
    is_archived: optional(boolean),
    schedule_mode: optional(oneOf('weekly', 'rotation')),
    ...flags
  }),
  workoutDays: schema({
    id,
    program_id: id,
    name: id,
    day_of_week: integer,
    order_index: optional(integer),
    schedule_from_date: optional(date),
    is_active: boolean,
    focus: text,
    notes: text,
    ...flags
  }),
  workoutExercises: schema({
    id,
    workout_day_id: id,
    exercise_id: id,
    fallback_exercise_id: optional(id),
    order_index: integer,
    planned_sets: positiveInteger,
    rep_range_min: integer,
    rep_range_max: integer,
    rest_seconds: number,
    progression_increment_kg: optional(progressionIncrement),
    notes: text,
    is_active: optional(boolean),
    ...flags
  }),
  workoutHistory: sessionSchema,
  setHistory: setSchema,
  foods: schema({
    id,
    name: id,
    serving_size: text,
    calories_per_serving: number,
    protein_per_serving: number,
    carbs_per_serving: number,
    fat_per_serving: number,
    is_quick_add: boolean,
    ...flags
  }),
  mealTemplates: schema({
    id,
    user_id: id,
    name: id,
    scheduled_time: scheduledTime,
    description: text,
    ...flags
  }),
  meals: schema({
    id,
    user_id: id,
    date,
    template_id: id,
    name: id,
    scheduled_time: scheduledTime,
    description: text,
    status: oneOf('PLANNED', 'CONSUMED', 'MISSED', 'SKIPPED', 'MISSING')
  }),
  mealItems: schema({
    id,
    meal_id: id,
    food_id: optional(id),
    name: id,
    calories: number,
    protein: number,
    carbs: number,
    fat: number,
    logged_at: optional(timestamp),
    grams: optional(grams),
    basis: optional(basisSchema),
    unknown_macros: optional((v, p) => list(v, oneOf(...macroKeys), p)),
    estimated: optional(boolean),
    portion_id: optional(id),
    allocation_meal_id: optional(id),
    confirmation_id: optional(id)
  }),
  weightLogs: schema({ id, user_id: id, date, weight: number }),
  activeSets: setSchema
};
type CatalogRow = { id: string; is_system?: boolean; is_modified?: boolean };

function seedCatalogs(owner: string) {
  return {
    exercises: EXERCISE_CATALOG,
    programs: [SEED_PROGRAM],
    workoutDays: SEED_WORKOUT_DAYS,
    workoutExercises: SEED_WORKOUT_EXERCISES,
    foods: SEED_FOODS,
    mealTemplates: SEED_MEAL_TEMPLATES.map((template) => ({
      ...template,
      user_id: owner
    }))
  };
}

type SeedCatalogKey = keyof ReturnType<typeof seedCatalogs>;

export function compactBackupPayload(
  backup: ReturnType<typeof createBackupPayload>
) {
  const data = backup.data;
  const catalogs = seedCatalogs(data.user.id);
  const catalogOrder: Partial<Record<SeedCatalogKey, string[]>> = {};

  function compact<T extends CatalogRow>(key: SeedCatalogKey, rows: T[]) {
    const seeds = new Map<string, CatalogRow>(
      catalogs[key].map((seed) => [seed.id, seed])
    );
    const ids = rows.map((row) => row.id);
    const defaultOrder = [
      ...seeds.keys(),
      ...ids.filter((id) => !seeds.has(id))
    ];
    // Only record IDs when default hydration would add or reorder rows.
    if (
      ids.length !== defaultOrder.length ||
      ids.some((id, index) => id !== defaultOrder[index])
    )
      catalogOrder[key] = ids;

    return rows.filter((row) => {
      if (row.is_system !== true || row.is_modified !== false) return true;
      const seed = seeds.get(row.id);
      return !seed || replaceEqualDeep(seed, row) !== seed;
    });
  }

  const compactData = {
    ...data,
    exercises: compact('exercises', data.exercises),
    programs: compact('programs', data.programs),
    workoutDays: compact('workoutDays', data.workoutDays),
    workoutExercises: compact('workoutExercises', data.workoutExercises),
    foods: compact('foods', data.foods),
    mealTemplates: compact('mealTemplates', data.mealTemplates)
  };
  return {
    ...backup,
    schema_version: 3 as const,
    catalog: 'compact' as const,
    ...(Object.keys(catalogOrder).length > 0 && { catalogOrder }),
    data: compactData
  };
}

function restoreCompactCatalog(
  rows: JsonObject[],
  seeds: CatalogRow[],
  storedOrder: unknown,
  path: string,
  eligibleSeedIds?: ReadonlySet<string>
) {
  const byId = new Map<string, JsonObject>();
  rows.forEach((row, index) => {
    const rowId = id(row.id, `${path}[${index}].id`) as string;
    if (byId.has(rowId)) fail(`${path}: ID trùng`);
    byId.set(rowId, row);
  });

  const seedById = new Map(seeds.map((seed) => [seed.id, seed]));
  const orderPath = `catalogOrder.${path}`;
  const order =
    storedOrder === undefined
      ? [...seedById.keys()].filter(
          (rowId) =>
            !eligibleSeedIds || eligibleSeedIds.has(rowId) || byId.has(rowId)
        )
      : (list(storedOrder, id, orderPath) as string[]);
  if (new Set(order).size !== order.length) fail(`${orderPath}: ID trùng`);
  const restored = order.map((rowId) => {
    const row = byId.get(rowId) ?? seedById.get(rowId);
    byId.delete(rowId);
    return row ?? fail(orderPath);
  });
  return [...restored, ...byId.values()];
}

// New implicit workout seeds can only be restored alongside their references.
function eligibleWorkoutSeedIds(key: string, data: JsonObject) {
  const ids = (catalog: SeedCatalogKey) =>
    new Set((data[catalog] as JsonObject[]).map((row) => row.id));

  if (key === 'workoutDays') {
    const programs = ids('programs');
    return new Set(
      SEED_WORKOUT_DAYS.filter((day) => programs.has(day.program_id)).map(
        (day) => day.id
      )
    );
  }

  if (key === 'workoutExercises') {
    const days = ids('workoutDays');
    const exercises = ids('exercises');
    return new Set(
      SEED_WORKOUT_EXERCISES.filter(
        (slot) =>
          days.has(slot.workout_day_id) &&
          exercises.has(slot.exercise_id) &&
          (!slot.fallback_exercise_id ||
            exercises.has(slot.fallback_exercise_id))
      ).map((slot) => slot.id)
    );
  }
}

function collection(value: unknown, rule: Rule, path: string): JsonObject[] {
  if (!Array.isArray(value)) fail(path);
  const ids = new Set<unknown>();
  return (value as unknown[]).map((entry, i) => {
    const result = rule(entry, `${path}[${i}]`) as JsonObject;
    if (ids.has(result.id)) fail(`${path}: ID trùng`);
    ids.add(result.id);
    return result;
  });
}
function list(value: unknown, rule: Rule, path: string) {
  if (!Array.isArray(value)) return fail(path);
  return value.map((entry, index) => rule(entry, `${path}[${index}]`));
}

export type ImportResult =
  | { success: true; data: PersistedAppData; warnings: string[] }
  | { success: false; error: string };

export function readLegacyTrackerBackup(snapshot: string): ImportResult {
  try {
    return validateImportPayload(
      JSON.stringify(createBackupPayload(readLegacyTrackerState(snapshot)))
    );
  } catch {
    return {
      success: false,
      error: 'Không đọc được dữ liệu tracker cũ trên trình duyệt.'
    };
  }
}

export function assignTrackerOwner(
  data: PersistedAppData,
  owner: string
): PersistedAppData {
  if (data.user.id === owner) return data;
  const withOwner = <T extends { user_id: string }>(entry: T): T => ({
    ...entry,
    user_id: owner
  });
  return {
    ...data,
    user: { ...data.user, id: owner },
    mealTemplates: data.mealTemplates.map(withOwner),
    meals: data.meals.map(withOwner),
    weightLogs: data.weightLogs.map(withOwner),
    workoutHistory: data.workoutHistory.map(withOwner),
    activeSession: data.activeSession && withOwner(data.activeSession)
  };
}

export function validateImportPayload(jsonText: string): ImportResult {
  try {
    const raw = object(JSON.parse(jsonText) as unknown, 'tệp JSON');
    const isCompact = raw.schema_version === 3;
    if (
      raw.app !== APP_IDENTIFIER ||
      (raw.schema_version !== 1 && raw.schema_version !== 2 && !isCompact)
    )
      fail('ứng dụng hoặc phiên bản');
    if (isCompact && raw.catalog !== 'compact') fail('catalog');
    if (raw.exported_at !== undefined)
      timestamp(raw.exported_at, 'exported_at');
    const input = object(raw.data, 'data');
    const warnings: string[] = [];
    const missingFoods = !isCompact && input.foods === undefined;
    const user = userSchema(input.user, 'user') as PersistedAppData['user'];
    const catalogs: Partial<Record<string, CatalogRow[]>> = seedCatalogs(
      user.id
    );
    const catalogOrder =
      isCompact && raw.catalogOrder !== undefined
        ? object(raw.catalogOrder, 'catalogOrder')
        : undefined;
    const data: JsonObject = { user };
    data.nutritionPlan =
      raw.schema_version === 1
        ? emptyNutritionPlan()
        : nutritionPlanSchema(input.nutritionPlan, 'nutritionPlan');
    let restoredMetadata = false;
    for (const [key, rule] of Object.entries(collectionSchemas)) {
      let entries: unknown =
        key === 'foods' && missingFoods ? SEED_FOODS : input[key];
      const catalog = catalogs[key];
      if (catalog && Array.isArray(entries)) {
        const seedIds = new Set(catalog.map((row) => row.id));
        const rows = entries.map((entry: unknown) => {
          const row = object(entry, key);
          if (row.is_system !== undefined && row.is_modified !== undefined)
            return row;
          restoredMetadata = true;
          return {
            ...row,
            is_system:
              row.is_system === undefined
                ? seedIds.has(row.id as string)
                : row.is_system,
            // An old backup may contain edited seed rows. Never overwrite them on hydration.
            is_modified: row.is_modified === undefined ? true : row.is_modified
          };
        });
        const storedOrder = catalogOrder?.[key];
        entries = isCompact
          ? restoreCompactCatalog(
              rows,
              catalog,
              storedOrder,
              key,
              storedOrder === undefined
                ? eligibleWorkoutSeedIds(key, data)
                : undefined
            )
          : rows;
      }
      data[key] = collection(entries, rule, key);
    }
    if (restoredMetadata)
      warnings.push(
        'Đã bổ sung thông tin danh mục còn thiếu trong bản sao lưu cũ và giữ nguyên nội dung để bảo toàn các chỉnh sửa của bạn.'
      );
    if (missingFoods)
      warnings.push(
        'Bản sao lưu cũ thiếu danh mục thực phẩm. Đã khôi phục danh mục mẫu; thực phẩm tùy chỉnh không được xuất trước đây không thể phục hồi. Nhật ký bữa ăn vẫn được giữ.'
      );
    data.activeSession =
      input.activeSession === null
        ? null
        : sessionSchema(input.activeSession, 'activeSession');
    data.activeProgramId =
      input.activeProgramId == null
        ? null
        : id(input.activeProgramId, 'activeProgramId');
    data.workoutScheduleOverrides = collection(
      input.workoutScheduleOverrides ?? [],
      schema({ workout_day_id: id, from_date: date, to_date: date }),
      'workoutScheduleOverrides'
    );
    data.restTimerActive = boolean(input.restTimerActive, 'restTimerActive');
    data.restTimerSeconds = number(input.restTimerSeconds, 'restTimerSeconds');
    data.restTimerEndsAt =
      input.restTimerEndsAt === null
        ? null
        : integer(input.restTimerEndsAt, 'restTimerEndsAt');
    if (
      data.restTimerEndsAt !== null &&
      !Number.isFinite(new Date(data.restTimerEndsAt as number).getTime())
    )
      fail('restTimerEndsAt');
    const water = object(input.waterLogs, 'waterLogs');
    data.waterLogs = Object.fromEntries(
      Object.entries(water).map(([key, value]) => {
        date(key, 'waterLogs.date');
        return [key, number(value, `waterLogs.${key}`)];
      })
    );

    // All scalar fields and collection elements have now been checked and copied.
    const result = data as unknown as PersistedAppData;
    const byId = <T extends { id: string }>(rows: T[]) =>
      new Map(rows.map((row) => [row.id, row]));
    const programs = byId(result.programs),
      days = byId(result.workoutDays),
      exercises = byId(result.exercises);
    const workoutExercises = byId(result.workoutExercises),
      meals = byId(result.meals),
      templates = byId(result.mealTemplates);
    const foods = byId(result.foods),
      history = byId(result.workoutHistory);
    const portions = byId(result.nutritionPlan.portions);
    const check = (condition: boolean, path: string) => {
      if (!condition) fail(path);
    };
    const owned = (owner: string, path: string) =>
      check(owner === result.user.id, `${path}: khác người dùng`);
    if (result.activeProgramId) {
      const activeProgram = programs.get(result.activeProgramId);
      check(!!activeProgram && !activeProgram.is_archived, 'activeProgramId');
    }
    for (const day of result.workoutDays)
      check(programs.has(day.program_id), `workoutDays.${day.id}.program_id`);
    const movedDates = new Set<string>();
    for (const entry of result.workoutScheduleOverrides) {
      const key = JSON.stringify([entry.workout_day_id, entry.from_date]);
      check(
        days.has(entry.workout_day_id) &&
          entry.from_date !== entry.to_date &&
          !movedDates.has(key),
        'workoutScheduleOverrides'
      );
      movedDates.add(key);
    }
    for (const exercise of result.workoutExercises) {
      check(
        days.has(exercise.workout_day_id) &&
          exercises.has(exercise.exercise_id),
        `workoutExercises.${exercise.id}: tham chiếu`
      );
      const fallbackId = exercise.fallback_exercise_id;
      check(
        fallbackId === undefined ||
          (fallbackId !== exercise.exercise_id && exercises.has(fallbackId)),
        `workoutExercises.${exercise.id}: fallback_exercise_id`
      );
      check(
        exercise.rep_range_min <= exercise.rep_range_max,
        `workoutExercises.${exercise.id}: khoảng reps`
      );
    }
    for (const template of result.mealTemplates)
      owned(template.user_id, `mealTemplates.${template.id}`);
    for (const meal of result.meals) {
      owned(meal.user_id, `meals.${meal.id}`);
      check(templates.has(meal.template_id), `meals.${meal.id}.template_id`);
    }
    for (const item of result.mealItems) {
      check(meals.has(item.meal_id), `mealItems.${item.id}.meal_id`);
      if (item.portion_id) {
        check(
          portions.has(item.portion_id) &&
            !!item.grams &&
            !!item.basis &&
            !!item.allocation_meal_id &&
            meals.has(item.allocation_meal_id),
          `mealItems.${item.id}.portion_id`
        );
      }
      if (item.food_id && !foods.has(item.food_id)) {
        if (!missingFoods) fail(`mealItems.${item.id}.food_id`);
        // Preserve the actual logged snapshot; do not invent a custom catalog entry.
        delete item.food_id;
      }
    }
    for (const portion of result.nutritionPlan.portions) {
      check(
        meals.has(portion.originMealId) &&
          portion.allocations.every((row) => meals.has(row.mealId)),
        'nutritionPlan.portions'
      );
      check(
        new Set(portion.allocations.map((row) => row.mealId)).size ===
          portion.allocations.length &&
          freePortionUnits(portion, result.mealItems) >= 0,
        'nutritionPlan.portions.grams'
      );
    }
    for (const log of result.weightLogs)
      owned(log.user_id, `weightLogs.${log.id}`);
    const sessions = [
      ...result.workoutHistory,
      ...(result.activeSession ? [result.activeSession] : [])
    ];
    if (result.activeSession)
      check(
        !history.has(result.activeSession.id),
        'activeSession: trùng lịch sử'
      );
    for (const session of sessions) {
      owned(session.user_id, `sessions.${session.id}`);
      check(
        days.has(session.workout_day_id),
        `sessions.${session.id}.workout_day_id`
      );
      if (session.end_time)
        check(
          Date.parse(session.end_time) >= Date.parse(session.start_time),
          `sessions.${session.id}: thời gian kết thúc`
        );
      if (session.status !== 'IN_PROGRESS')
        check(
          !!session.end_time,
          `sessions.${session.id}: thiếu thời gian kết thúc`
        );
      else
        check(
          session.end_time === undefined,
          `sessions.${session.id}: buổi đang tập đã có thời gian kết thúc`
        );
      const loaded = session.loaded_planned_exercises ?? [];
      check(
        new Set(loaded).size === loaded.length,
        `sessions.${session.id}: bài tập trùng`
      );
      for (const exerciseId of loaded)
        check(
          workoutExercises.get(exerciseId)?.workout_day_id ===
            session.workout_day_id,
          `sessions.${session.id}: bài tập khác ngày`
        );
      for (const slotId of Object.keys(session.planned_set_counts ?? {})) {
        check(
          workoutExercises.get(slotId)?.workout_day_id ===
            session.workout_day_id,
          `sessions.${session.id}: kế hoạch hiệp khác ngày`
        );
      }
      for (const [slotId, exerciseId] of Object.entries(
        session.exercise_substitutions ?? {}
      )) {
        check(
          workoutExercises.get(slotId)?.workout_day_id ===
            session.workout_day_id && exercises.has(exerciseId),
          `sessions.${session.id}: bài thay thế`
        );
      }
    }
    for (const session of result.workoutHistory)
      check(
        session.status === 'COMPLETED',
        `workoutHistory.${session.id}.status`
      );
    if (result.activeSession)
      check(
        result.activeSession.status !== 'COMPLETED',
        'activeSession.status'
      );
    if (!result.activeSession)
      check(result.activeSets.length === 0, 'activeSets: thiếu buổi tập');
    const allSetIds = new Set<string>();
    for (const [rows, active] of [
      [result.setHistory, false],
      [result.activeSets, true]
    ] as const) {
      for (const set of rows) {
        check(!allSetIds.has(set.id), 'sets: ID trùng');
        allSetIds.add(set.id);
        const session = active
          ? result.activeSession
          : history.get(set.session_id);
        check(
          !!session && session.id === set.session_id,
          `sets.${set.id}.session_id`
        );
        const slot = workoutExercises.get(set.workout_exercise_id);
        check(
          !!slot && slot.workout_day_id === session?.workout_day_id,
          `sets.${set.id}: bài tập khác buổi`
        );
        if (slot && session) {
          const exerciseId = getWorkoutSetExerciseId(
            set,
            session,
            slot.exercise_id
          );
          check(
            exerciseId === getSessionExerciseId(session, slot),
            `sets.${set.id}: sai bài đã tập`
          );
          // Restore the actual exercise for older substituted sets used in history and PR calculations.
          if (exerciseId !== slot.exercise_id) set.exercise_id = exerciseId;
        }
      }
    }
    check(
      result.restTimerActive
        ? result.restTimerEndsAt !== null
        : result.restTimerEndsAt === null,
      'timer: trạng thái không nhất quán'
    );
    if (result.restTimerActive)
      check(
        result.activeSession?.status === 'IN_PROGRESS',
        'timer: thiếu buổi đang tập'
      );
    return { success: true, data: result, warnings };
  } catch (error: unknown) {
    return {
      success: false,
      error:
        error instanceof Error ? error.message : 'Không thể đọc tệp sao lưu.'
    };
  }
}
