import {
  localDateKeyToVietnamNoonIso,
  toLocalDateKey
} from '../../tracker/model/analytics';
import type {
  Meal,
  MealItem,
  MealTemplate,
  User
} from '../../tracker/model/types';
import {
  loggedMacros,
  macroKeys,
  type AvailableMacros,
  type MacroKey,
  type Macros
} from './macro-values';
export {
  macroKeys,
  type MacroKey,
  type Macros,
  type AvailableMacros
} from './macro-values';
export type FoodBasis = {
  id: string;
  name: string;
  grams: number;
  macros: AvailableMacros;
  estimated?: boolean;
};
export type RecipeLine = {
  food: FoodBasis;
  units: number;
  countLabel?: string;
};
export type MealPattern = { name: string; time: string; lines: RecipeLine[] };
export type MealPrep = { meals: MealPattern[]; reference: Macros | null };
export type Portion = {
  id: string;
  originMealId: string;
  food: FoodBasis;
  units: number;
  removed: number;
  allocations: { mealId: string; units: number }[];
  countLabel?: string;
};
export type NutritionPlan = {
  setup: MealPrep | null;
  days: Record<string, AvailableMacros>;
  portions: Portion[];
};
export type NutritionData = {
  mealTemplates: MealTemplate[];
  meals: Meal[];
  mealItems: MealItem[];
  nutritionPlan: NutritionPlan;
};
export type PortionedAmount = { id: string; units: number };

export type MealAction =
  | {
      type: 'move';
      from: string;
      to: string;
      portions?: PortionedAmount[];
      replace?: boolean;
    }
  | { type: 'assign'; portionId: string; to: string; units: number }
  | { type: 'close'; mealId: string; status: 'SKIPPED' | 'MISSING' }
  | {
      type: 'eat';
      mealId: string;
      key: string;
      timestamp: string;
      portions: PortionedAmount[];
      discardRemainder?: boolean;
    }
  | {
      type: 'replace-line';
      mealId: string;
      portionId: string;
      key: string;
      food: FoodBasis;
      units: number;
    }
  | {
      type: 'manual';
      mealId: string;
      key: string;
      timestamp: string;
      name: string;
      macros: AvailableMacros;
      replace?: boolean;
      food?: FoodBasis;
      grams?: number;
    }
  | {
      type: 'edit';
      itemId: string;
      mealId: string;
      timestamp: string;
      grams?: number;
      macros?: AvailableMacros;
    }
  | { type: 'remove'; itemId: string };

export const emptyNutritionPlan = (): NutritionPlan => ({
  setup: null,
  days: {},
  portions: []
});

export function isGram(value: number) {
  return (
    Number.isFinite(value) &&
    value > 0 &&
    Number.isSafeInteger(Math.round(value * 10)) &&
    Math.abs(value * 10 - Math.round(value * 10)) < 1e-7
  );
}

export function amountMacros(food: FoodBasis, grams: number): AvailableMacros {
  const scale = (key: MacroKey) =>
    food.macros[key] === null ? null : (food.macros[key] * grams) / food.grams;
  return {
    calories: scale('calories'),
    protein: scale('protein'),
    carbs: scale('carbs'),
    fat: scale('fat')
  };
}

export function targetsFromUser(
  user: Pick<
    User,
    'target_calories' | 'target_protein' | 'target_carbs' | 'target_fat'
  >
): AvailableMacros {
  return {
    calories: user.target_calories || null,
    protein: user.target_protein || null,
    carbs: user.target_carbs || null,
    fat: user.target_fat || null
  };
}

export function buildDailyPlan<T extends NutritionData>(
  input: T,
  owner: string,
  date: string,
  goals?: AvailableMacros
): T {
  const { setup, days, portions } = input.nutritionPlan;
  if (!setup || Object.hasOwn(days, date)) return input;
  const templates: MealTemplate[] = setup.meals.map((pattern, index) => ({
    id: 'prep-template-' + index,
    user_id: owner,
    name: pattern.name,
    scheduled_time: pattern.time,
    description: '',
    is_system: false,
    is_modified: true
  }));
  const meals: Meal[] = templates.map((template) => ({
    ...template,
    id: template.id + '-' + date,
    template_id: template.id,
    date,
    status: 'PLANNED'
  }));
  const prepared = setup.meals.flatMap((pattern, index) => {
    const mealId = 'prep-template-' + index + '-' + date;
    return pattern.lines.map((line, lineIndex): Portion => ({
      id: mealId + '-portion-' + lineIndex,
      originMealId: mealId,
      food: line.food,
      units: line.units,
      removed: 0,
      countLabel: line.countLabel,
      allocations: [{ mealId, units: line.units }]
    }));
  });
  const target =
    goals && macroKeys.some((key) => goals[key] !== null)
      ? goals
      : setup.reference;
  return {
    ...input,
    mealTemplates: [
      ...input.mealTemplates.filter(
        (row) => !templates.some((template) => template.id === row.id)
      ),
      ...templates
    ],
    meals: [
      ...input.meals,
      ...meals.filter(
        (meal) => !input.meals.some((existing) => existing.id === meal.id)
      )
    ],
    nutritionPlan: {
      ...input.nutritionPlan,
      portions: [...portions, ...prepared],
      days: {
        ...days,
        [date]: target ?? {
          calories: null,
          protein: null,
          carbs: null,
          fat: null
        }
      }
    }
  };
}

export function mealGrams(data: NutritionData, mealId: string) {
  return data.nutritionPlan.portions.flatMap((portion) => {
    const allocation = portion.allocations.find((row) => row.mealId === mealId);
    return allocation
      ? [
          {
            id: portion.id,
            units: allocation.units,
            food: portion.food,
            countLabel: portion.countLabel
          }
        ]
      : [];
  });
}

function scheduledSeconds(time: string) {
  const [clock = '', period] = time.split(' ');
  const [hour = 0, minute = 0, second = 0] = clock.split(':').map(Number);
  let hour24 = hour;
  if (period === 'Sáng') hour24 = hour % 12;
  // A legacy noon label can mean either 11:30 or 13:00.
  if (
    period === 'Chiều' ||
    period === 'Tối' ||
    (period === 'Trưa' && hour < 6)
  ) {
    hour24 = (hour % 12) + 12;
  }
  return hour24 * 3600 + minute * 60 + second;
}

export function compareScheduledMeals(a: Meal, b: Meal) {
  return (
    scheduledSeconds(a.scheduled_time) - scheduledSeconds(b.scheduled_time)
  );
}

export function getPendingPlannedMeals(
  data: NutritionData,
  date: string
): { meal: Meal; lines: ReturnType<typeof mealGrams> }[] {
  return data.meals
    .flatMap((meal) => {
      if (
        meal.date !== date ||
        meal.status === 'SKIPPED' ||
        meal.status === 'MISSING'
      )
        return [];
      const lines = mealGrams(data, meal.id).filter((line) => line.units > 0);
      return lines.length ? [{ meal, lines }] : [];
    })
    .sort((a, b) => compareScheduledMeals(a.meal, b.meal));
}

export function freePortionUnits(portion: Portion, items: MealItem[]) {
  const eaten = items.reduce(
    (sum, item) =>
      item.portion_id === portion.id
        ? sum + Math.round((item.grams ?? 0) * 10)
        : sum,
    0
  );
  return (
    portion.units -
    portion.removed -
    eaten -
    portion.allocations.reduce((sum, row) => sum + row.units, 0)
  );
}

export function mealLogTimestamp(date: string) {
  return date === toLocalDateKey(new Date())
    ? new Date().toISOString()
    : localDateKeyToVietnamNoonIso(date);
}

const invalidAmount = () =>
  new Error('Lượng đã chọn vượt số gam còn lại hoặc không hợp lệ.');
function setUnits(portion: Portion, mealId: string, units: number) {
  if (!Number.isSafeInteger(units) || units < 0) throw invalidAmount();
  portion.allocations = portion.allocations.filter(
    (row) => row.mealId !== mealId
  );
  if (units) portion.allocations.push({ mealId, units });
}

function applyMacros(macros: AvailableMacros) {
  for (const key of macroKeys) {
    const value = macros[key];
    if (value !== null && (!Number.isFinite(value) || value < 0))
      throw invalidAmount();
  }
  return {
    calories: macros.calories ?? 0,
    protein: macros.protein ?? 0,
    carbs: macros.carbs ?? 0,
    fat: macros.fat ?? 0,
    unknown_macros: macroKeys.filter((key) => macros[key] === null)
  };
}

export function applyMealAction(
  input: NutritionData,
  action: MealAction
): NutritionData {
  const data = structuredClone({
    mealTemplates: input.mealTemplates,
    meals: input.meals,
    mealItems: input.mealItems,
    nutritionPlan: input.nutritionPlan
  });
  const { portions } = data.nutritionPlan;
  const getMeal = (id: string) => {
    const meal = data.meals.find((row) => row.id === id);
    if (!meal) throw new Error('Không tìm thấy bữa đã chọn.');
    return meal;
  };
  const getPortion = (id: string) => {
    const portion = portions.find((row) => row.id === id);
    if (!portion) throw new Error('Không tìm thấy phần đã chọn.');
    return portion;
  };
  const reserved = (portion: Portion, id: string) =>
    portion.allocations.find((row) => row.mealId === id)?.units ?? 0;
  const changeAllocation = (portion: Portion, id: string, delta: number) =>
    setUnits(portion, id, reserved(portion, id) + delta);
  const clearMeal = (id: string, discard: boolean) => {
    for (const portion of portions) {
      const units = reserved(portion, id);
      if (!units) continue;
      setUnits(portion, id, 0);
      if (discard) portion.removed += units;
    }
  };
  const reopen = (meal: Meal) => {
    if (meal.status === 'SKIPPED' || meal.status === 'MISSING')
      meal.status = 'PLANNED';
  };
  const validateLogDate = (meal: Meal, timestamp: string) => {
    if (
      !Number.isFinite(Date.parse(timestamp)) ||
      toLocalDateKey(timestamp) !== meal.date
    ) {
      throw new Error('Ngày thực ăn cần khớp với bữa đã chọn.');
    }
  };

  switch (action.type) {
    case 'move': {
      getMeal(action.from);
      const dest = getMeal(action.to);
      if (action.from === action.to) return input;
      if (action.replace) clearMeal(action.to, false);
      for (const line of action.portions ?? mealGrams(data, action.from)) {
        if (!Number.isSafeInteger(line.units) || line.units <= 0)
          throw invalidAmount();
        const portion = getPortion(line.id);
        changeAllocation(portion, action.from, -line.units);
        changeAllocation(portion, action.to, line.units);
      }
      reopen(dest);
      break;
    }
    case 'assign': {
      const dest = getMeal(action.to);
      const portion = getPortion(action.portionId);
      if (
        !Number.isSafeInteger(action.units) ||
        action.units <= 0 ||
        action.units > freePortionUnits(portion, data.mealItems)
      )
        throw invalidAmount();
      changeAllocation(portion, action.to, action.units);
      reopen(dest);
      break;
    }
    case 'close':
      getMeal(action.mealId).status = action.status;
      clearMeal(action.mealId, true);
      break;
    case 'replace-line': {
      const meal = getMeal(action.mealId);
      if (portions.some((portion) => portion.id === action.key)) return input;
      const previous = getPortion(action.portionId);
      if (
        reserved(previous, meal.id) <= 0 ||
        !Number.isSafeInteger(action.units) ||
        action.units <= 0
      )
        throw invalidAmount();
      setUnits(previous, meal.id, 0);
      portions.push({
        id: action.key,
        originMealId: meal.id,
        food: action.food,
        units: action.units,
        removed: 0,
        allocations: [{ mealId: meal.id, units: action.units }]
      });
      break;
    }
    case 'eat': {
      const meal = getMeal(action.mealId);
      validateLogDate(meal, action.timestamp);
      if (
        data.mealItems.some((item) => item.confirmation_id === action.key) ||
        !action.portions.length
      )
        return input;
      for (const line of action.portions) {
        if (!Number.isSafeInteger(line.units) || line.units <= 0)
          throw invalidAmount();
        const portion = getPortion(line.id);
        changeAllocation(portion, meal.id, -line.units);
        const grams = line.units / 10;
        data.mealItems.push({
          id: action.key + '-' + data.mealItems.length,
          meal_id: meal.id,
          name: portion.food.name,
          grams,
          basis: portion.food,
          portion_id: portion.id,
          allocation_meal_id: meal.id,
          confirmation_id: action.key,
          logged_at: action.timestamp,
          ...applyMacros(amountMacros(portion.food, grams)),
          estimated: portion.food.estimated === true
        });
      }
      if (action.discardRemainder) clearMeal(meal.id, true);
      reopen(meal);
      break;
    }
    case 'manual': {
      const meal = getMeal(action.mealId);
      validateLogDate(meal, action.timestamp);
      if (data.mealItems.some((item) => item.confirmation_id === action.key))
        return input;
      if (
        !action.name.trim() ||
        (action.grams !== undefined && !isGram(action.grams))
      )
        throw invalidAmount();
      if (action.replace) clearMeal(meal.id, false);
      const macros =
        action.food && action.grams !== undefined
          ? amountMacros(action.food, action.grams)
          : action.macros;
      data.mealItems.push({
        id: action.key,
        meal_id: meal.id,
        name: action.name.trim(),
        logged_at: action.timestamp,
        confirmation_id: action.key,
        grams: action.grams,
        basis: action.food,
        estimated: action.food?.estimated ?? !action.food,
        ...applyMacros(macros)
      });
      reopen(meal);
      break;
    }
    case 'edit':
    case 'remove': {
      const index = data.mealItems.findIndex((row) => row.id === action.itemId);
      const item = data.mealItems[index];
      if (!item) return input;
      const grams = action.type === 'remove' ? 0 : (action.grams ?? item.grams);
      if (
        action.type === 'edit' &&
        action.grams !== undefined &&
        (!item.basis || !isGram(action.grams))
      )
        throw invalidAmount();
      if (item.portion_id && item.allocation_meal_id) {
        const source = getMeal(item.allocation_meal_id);
        const portion = getPortion(item.portion_id);
        const delta = Math.round(((grams ?? 0) - (item.grams ?? 0)) * 10);
        if (
          delta > 0 ||
          (delta < 0 &&
            source.status !== 'SKIPPED' &&
            source.status !== 'MISSING')
        ) {
          changeAllocation(portion, source.id, -delta);
        }
      }
      if (action.type === 'remove') data.mealItems.splice(index, 1);
      else {
        validateLogDate(getMeal(action.mealId), action.timestamp);
        const values =
          item.basis && grams !== undefined
            ? amountMacros(item.basis, grams)
            : action.macros;
        data.mealItems[index] = {
          ...item,
          meal_id: action.mealId,
          logged_at: action.timestamp,
          grams,
          ...(values && applyMacros(values))
        };
      }
      break;
    }
  }
  return data;
}

export function summarizeNutritionDay(
  data: NutritionData,
  date: string,
  fallback?: AvailableMacros
) {
  const meals = data.meals.filter((meal) => meal.date === date);
  const pendingMeals = getPendingPlannedMeals(data, date);
  const items = data.mealItems.filter(
    (item) =>
      item.logged_at && toLocalDateKey(new Date(item.logged_at)) === date
  );
  const { totals: actual, unknown } = loggedMacros(items);
  const target = data.nutritionPlan.days[date] ??
    fallback ?? { calories: null, protein: null, carbs: null, fat: null };
  const projected = { ...actual };
  const projectedUnknown = new Set(unknown);
  for (const { lines } of pendingMeals) {
    for (const line of lines) {
      const amounts = amountMacros(line.food, line.units / 10);
      for (const key of macroKeys) {
        const value = amounts[key];
        if (value === null) projectedUnknown.add(key);
        else projected[key] += value;
      }
    }
  }
  const delta = (key: MacroKey) =>
    target[key] === null || unknown.has(key) ? null : target[key] - actual[key];
  const remaining = {
    calories: delta('calories'),
    protein: delta('protein'),
    carbs: delta('carbs'),
    fat: delta('fat')
  };
  const incomplete =
    date < toLocalDateKey(new Date()) &&
    (pendingMeals.length > 0 ||
      (!Object.hasOwn(data.nutritionPlan.days, date) &&
        meals.some(
          (meal) =>
            (meal.status === 'PLANNED' || meal.status === 'MISSED') &&
            !items.some((item) => item.meal_id === meal.id)
        )));
  return {
    actual,
    target,
    remaining,
    projected,
    unknown,
    projectedUnknown,
    incomplete,
    pendingMeals
  };
}
