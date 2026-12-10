import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useShallow } from 'zustand/react/shallow';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import { toLocalDateKey } from '../../tracker/model/analytics';
import { customFoodBasis, foodCatalogQuery } from '../api/food-catalog';
import { mealGrams, mealLogTimestamp } from '../model/meal-planning';
import Nutrition from './Nutrition';

export default function TrackerNutrition({ today }: { today: string }) {
  const [manualDate, setManualDate] = useState<string | null>(null);
  const [draftDate, setDraftDate] = useState<string | null>(null);
  const selectedDate = manualDate ?? draftDate ?? today;
  const state = useTrackerStore(
    useShallow((s) => ({
      user: s.user,
      foods: s.foods,
      meals: s.meals,
      mealTemplates: s.mealTemplates,
      mealItems: s.mealItems,
      nutritionPlan: s.nutritionPlan,
      water: s.waterLogs[selectedDate] ?? 0,
      saveMealPrep: s.saveMealPrep,
      planNutritionDay: s.planNutritionDay,
      changeNutrition: s.changeNutrition,
      addWater: s.addWater,
      ensureMealsForDate: s.ensureMealsForDate
    }))
  );
  const { data, isError, refetch } = useQuery(foodCatalogQuery(state.user.id));
  const { planNutritionDay, nutritionPlan } = state;
  useEffect(() => {
    if (
      nutritionPlan.setup &&
      selectedDate === today &&
      !Object.hasOwn(nutritionPlan.days, selectedDate)
    ) {
      planNutritionDay(selectedDate);
    }
  }, [planNutritionDay, selectedDate, nutritionPlan, today]);

  function checkDate() {
    if (
      manualDate === null &&
      draftDate === null &&
      selectedDate !== toLocalDateKey(new Date())
    ) {
      throw new Error('Đã sang ngày mới. Chọn bữa hôm nay để ghi món.');
    }
  }

  return (
    <Nutrition
      key={state.user.id + '/' + selectedDate}
      today={today}
      selectedDate={selectedDate}
      setSelectedDate={(date) => setManualDate(date === today ? null : date)}
      setDraftDate={setDraftDate}
      user={state.user}
      data={state}
      catalog={[...(data ?? []), ...customFoodBasis(state.foods)]}
      catalogError={isError}
      retryCatalog={() => {
        void refetch();
      }}
      saveSetup={state.saveMealPrep}
      apply={(action, date) => {
        checkDate();
        state.changeNutrition(action, date);
      }}
      createDay={() => state.planNutritionDay(selectedDate)}
      addLogSlots={() => state.ensureMealsForDate(selectedDate)}
      water={state.water}
      addWater={(ml) => state.addWater(ml, selectedDate)}
      confirmMeal={(mealId) => {
        checkDate();
        const current = useTrackerStore.getState();
        const portions = mealGrams(current, mealId);
        if (portions.length)
          current.changeNutrition({
            type: 'eat',
            mealId,
            key: 'nutrition-' + crypto.randomUUID(),
            portions,
            timestamp: mealLogTimestamp(selectedDate)
          });
      }}
    />
  );
}
