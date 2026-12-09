import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useShallow } from 'zustand/react/shallow';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import { toLocalDateKey } from '../../tracker/model/analytics';
import { customFoodBasis, foodCatalogQuery } from '../api/food-catalog';
import { mealGrams, mealLogTimestamp } from '../model/meal-planning';
import Nutrition from './Nutrition';

export default function TrackerNutrition() {
  const [selectedDate, setSelectedDate] = useState(() => toLocalDateKey(new Date()));
  const state = useTrackerStore(useShallow(s => ({
    user: s.user, foods: s.foods, meals: s.meals, mealTemplates: s.mealTemplates, mealItems: s.mealItems,
    nutritionPlan: s.nutritionPlan, water: s.waterLogs[selectedDate] ?? 0,
    saveMealPrep: s.saveMealPrep, planNutritionDay: s.planNutritionDay, changeNutrition: s.changeNutrition,
    addWater: s.addWater, ensureMealsForDate: s.ensureMealsForDate,
  })));
  const { data, isError, refetch } = useQuery(foodCatalogQuery(state.user.id));
  const { planNutritionDay, nutritionPlan } = state;
  useEffect(() => {
    if (nutritionPlan.setup && selectedDate === toLocalDateKey(new Date()) && !Object.hasOwn(nutritionPlan.days, selectedDate)) {
      planNutritionDay(selectedDate);
    }
  }, [planNutritionDay, selectedDate, nutritionPlan]);

  return <Nutrition key={state.user.id} selectedDate={selectedDate} setSelectedDate={setSelectedDate}
    user={state.user} data={state} catalog={[...(data ?? []), ...customFoodBasis(state.foods)]}
    catalogError={isError} retryCatalog={() => { void refetch(); }}
    saveSetup={state.saveMealPrep} apply={state.changeNutrition}
    createDay={() => state.planNutritionDay(selectedDate)} addLogSlots={() => state.ensureMealsForDate(selectedDate)}
    water={state.water} addWater={ml => state.addWater(ml, selectedDate)}
    confirmMeal={mealId => {
      const current = useTrackerStore.getState();
      const portions = mealGrams(current, mealId);
      if (portions.length) current.changeNutrition({
        type: 'eat', mealId, key: 'nutrition-' + crypto.randomUUID(), portions, timestamp: mealLogTimestamp(selectedDate),
      });
    }} />;
}
