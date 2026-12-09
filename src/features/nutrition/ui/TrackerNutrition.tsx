import { useEffect, useState } from 'react';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import { getTrackerDisplayUser, toLocalDateKey } from '../../tracker/model/analytics';
import Nutrition from './Nutrition';

export default function TrackerNutrition() {
  const [selectedDate, setSelectedDate] = useState(() => toLocalDateKey(new Date()));
  const user = useTrackerStore((s) => s.user);
  const foods = useTrackerStore((s) => s.foods);
  const mealItems = useTrackerStore((s) => s.mealItems);
  const addWater = useTrackerStore((s) => s.addWater);
  const logMealItem = useTrackerStore((s) => s.logMealItem);
  const completeMeal = useTrackerStore((s) => s.completeMeal);
  const removeMealItem = useTrackerStore((s) => s.removeMealItem);
  const ensureMealsForDate = useTrackerStore((s) => s.ensureMealsForDate);
  const dailyWater = useTrackerStore((s) => s.waterLogs[selectedDate] ?? 0);

  // Track changes made by meal actions and by ensuring the selected day.
  const meals = useTrackerStore(s => s.meals);
  const mealTemplates = useTrackerStore(s => s.mealTemplates);
  const todayMeals = meals.filter(meal => meal.date === selectedDate).sort((a, b) =>
    mealTemplates.findIndex(template => template.id === a.template_id) -
    mealTemplates.findIndex(template => template.id === b.template_id),
  );

  useEffect(() => {
    ensureMealsForDate(selectedDate);
  }, [selectedDate, ensureMealsForDate]);

  return <Nutrition {...{ selectedDate, setSelectedDate, foods, mealItems, addWater, logMealItem, completeMeal, removeMealItem, dailyWater }}
    user={getTrackerDisplayUser(user)} meals={todayMeals}
    waterTarget={4000} />;
}
