import type { StateCreator } from 'zustand';
import {
  toLocalDateKey,
  localDateKeyToVietnamNoonIso
} from '../../tracker/model/analytics';
import {
  SEED_FOODS,
  SEED_MEAL_TEMPLATES,
  SEED_MEALS,
  SEED_MEAL_ITEMS
} from '../../tracker/model/seed';
import type { TrackerEditorState } from '../../tracker/model/tracker-store';
import type {
  Food,
  Meal,
  MealItem,
  MealTemplate
} from '../../tracker/model/types';
import {
  applyMealAction,
  buildDailyPlan,
  emptyNutritionPlan,
  targetsFromUser,
  type MealAction,
  type MealPrep,
  type NutritionPlan
} from './meal-planning';

export interface NutritionState {
  foods: Food[];
  mealTemplates: MealTemplate[];
  meals: Meal[];
  mealItems: MealItem[];
  waterLogs: Record<string, number>;
  nutritionPlan: NutritionPlan;
  saveMealPrep: (setup: MealPrep, date?: string) => void;
  planNutritionDay: (date: string) => void;
  changeNutrition: (action: MealAction, destinationDate?: string) => void;

  logMealItem: (mealId: string, food: Food, dateKey: string) => void;
  removeMealItem: (itemId: string) => void;
  completeMeal: (mealId: string) => void;
  addWater: (ml: number, dateKey: string) => void;
  getWaterForDate: (dateKey: string) => number;
  getMealsForDate: (dateKey: string) => Meal[];
  ensureMealsForDate: (dateKey: string) => void;
}

export function expirePlannedMeals(
  meals: Meal[],
  today = toLocalDateKey(new Date())
): Meal[] {
  return meals.map((meal) =>
    meal.date < today && meal.status === 'PLANNED'
      ? { ...meal, status: 'MISSED' }
      : meal
  );
}

export const createNutritionSlice: StateCreator<
  TrackerEditorState,
  [],
  [],
  NutritionState
> = (set, get) => ({
  foods: SEED_FOODS,
  mealTemplates: SEED_MEAL_TEMPLATES,
  meals: SEED_MEALS,
  mealItems: SEED_MEAL_ITEMS,
  waterLogs: { [toLocalDateKey(new Date())]: 3200 },
  nutritionPlan: emptyNutritionPlan(),

  saveMealPrep: (setup, date) =>
    set((state) => {
      const nutritionPlan = {
        ...state.nutritionPlan,
        setup: structuredClone(setup)
      };
      const current = {
        nutritionPlan,
        meals: state.meals,
        mealItems: state.mealItems,
        mealTemplates: state.mealTemplates
      };
      return date
        ? buildDailyPlan(
            current,
            state.user.id,
            date,
            targetsFromUser(state.user)
          )
        : { nutritionPlan };
    }),

  planNutritionDay: (date) =>
    set((state) =>
      buildDailyPlan(state, state.user.id, date, targetsFromUser(state.user))
    ),

  changeNutrition: (action, destinationDate) =>
    set((state) => {
      const needsDestination =
        action.type === 'move' &&
        !state.meals.some((meal) => meal.id === action.to);
      const prepared =
        needsDestination &&
        destinationDate &&
        destinationDate >= toLocalDateKey(new Date())
          ? buildDailyPlan(
              state,
              state.user.id,
              destinationDate,
              targetsFromUser(state.user)
            )
          : state;
      return applyMealAction(prepared, action);
    }),

  logMealItem: (mealId, food, dateKey) => {
    const todayKey = toLocalDateKey(new Date());
    const loggedAt =
      dateKey === todayKey
        ? new Date().toISOString()
        : localDateKeyToVietnamNoonIso(dateKey);

    set((state) => ({
      mealItems: [
        ...state.mealItems,
        {
          id: 'mi-' + crypto.randomUUID(),
          meal_id: mealId,
          food_id: food.id,
          name: food.name,
          calories: food.calories_per_serving,
          protein: food.protein_per_serving,
          carbs: food.carbs_per_serving,
          fat: food.fat_per_serving,
          logged_at: loggedAt
        }
      ]
    }));
  },

  completeMeal: (mealId) =>
    set((state) => ({
      meals: state.meals.map((m) =>
        m.id === mealId ? { ...m, status: 'CONSUMED' } : m
      )
    })),

  removeMealItem: (itemId) =>
    set((state) => ({
      mealItems: state.mealItems.filter((mealItem) => mealItem.id !== itemId)
    })),

  addWater: (ml, dateKey) =>
    set((state) => ({
      waterLogs: {
        ...state.waterLogs,
        [dateKey]: (state.waterLogs[dateKey] || 0) + ml
      }
    })),

  getWaterForDate: (dateKey) => {
    const { waterLogs } = get();
    return waterLogs[dateKey] || 0;
  },

  getMealsForDate: (dateKey) => {
    const { meals, mealTemplates } = get();
    return meals
      .filter((m) => m.date === dateKey)
      .sort((a, b) => {
        const tA = mealTemplates.findIndex((t) => t.id === a.template_id);
        const tB = mealTemplates.findIndex((t) => t.id === b.template_id);
        return tA - tB;
      });
  },

  ensureMealsForDate: (dateKey) => {
    const { meals, mealTemplates, nutritionPlan } = get();
    const reconciledMeals = expirePlannedMeals(meals);

    const newMeals: Meal[] = [];

    const preparedTemplates = mealTemplates.filter((template) =>
      template.id.startsWith('prep-template-')
    );
    const templates =
      nutritionPlan.setup && preparedTemplates.length
        ? preparedTemplates
        : mealTemplates;
    for (const template of templates) {
      const exists = meals.some(
        (m) => m.template_id === template.id && m.date === dateKey
      );

      if (!exists) {
        newMeals.push({
          id: template.id + '-' + dateKey,
          user_id: template.user_id,
          date: dateKey,
          template_id: template.id,
          name: template.name,
          scheduled_time: template.scheduled_time,
          description: template.description,
          status: dateKey < toLocalDateKey(new Date()) ? 'MISSED' : 'PLANNED'
        });
      }
    }

    if (
      newMeals.length > 0 ||
      reconciledMeals.some((meal, i) => meal !== meals[i])
    ) {
      set({ meals: [...reconciledMeals, ...newMeals] });
    }
  }
});
