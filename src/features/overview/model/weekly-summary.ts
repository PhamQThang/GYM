import type { NutritionPlan } from '../../nutrition/model/meal-planning';
import { shiftDateKey, toLocalDateKey } from '../../tracker/model/analytics';
import type {
  Meal,
  MealItem,
  User,
  WeightLog,
  WorkoutExercise,
  WorkoutSession,
  WorkoutSet
} from '../../tracker/model/types';
import {
  getLoggedWorkoutSessions,
  getWorkoutDateWeekday,
  getWorkoutSetExerciseId
} from '../../workout/model/workout-plans';

type WeeklyData = {
  user: Pick<User, 'id'>;
  workoutHistory: WorkoutSession[];
  setHistory: WorkoutSet[];
  workoutExercises: Pick<WorkoutExercise, 'id' | 'exercise_id'>[];
  meals: Meal[];
  mealItems: MealItem[];
  nutritionPlan: NutritionPlan;
  weightLogs: WeightLog[];
};

type RepResult = {
  exerciseId: string;
  weight: number;
  previousReps: number;
  reps: number;
};

function getRepImprovements(
  sessions: WorkoutSession[],
  data: WeeklyData,
  fromDate: string
) {
  const slots = new Map(
    data.workoutExercises.map((slot) => [slot.id, slot.exercise_id])
  );
  const setsBySession = new Map<string, WorkoutSet[]>();
  for (const set of data.setHistory) {
    if (set.status !== 'COMPLETED' || set.reps <= 0) continue;
    const sets = setsBySession.get(set.session_id);
    if (sets) sets.push(set);
    else setsBySession.set(set.session_id, [set]);
  }

  const baseline = new Map<string, number>();
  const improvements = new Map<string, RepResult>();
  for (const session of sessions) {
    const sessionBests = new Map<string, Omit<RepResult, 'previousReps'>>();
    for (const set of setsBySession.get(session.id) ?? []) {
      const exerciseId = getWorkoutSetExerciseId(
        set,
        session,
        slots.get(set.workout_exercise_id)
      );
      if (!exerciseId) continue;
      const key = JSON.stringify([exerciseId, set.weight]);
      if (set.reps > (sessionBests.get(key)?.reps ?? 0)) {
        sessionBests.set(key, {
          exerciseId,
          weight: set.weight,
          reps: set.reps
        });
      }
    }
    const beforeWeek = toLocalDateKey(session.start_time) < fromDate;
    for (const [key, result] of sessionBests) {
      const previousReps = baseline.get(key);
      if (beforeWeek)
        baseline.set(key, Math.max(previousReps ?? 0, result.reps));
      else if (previousReps === undefined) baseline.set(key, result.reps);
      else if (result.reps > (improvements.get(key)?.reps ?? previousReps)) {
        improvements.set(key, { ...result, previousReps });
      }
    }
  }
  return [...improvements.values()].sort(
    (a, b) => b.reps - b.previousReps - (a.reps - a.previousReps)
  );
}

function getMealLogCoverage(data: WeeklyData, weekDates: Set<string>) {
  const meals = data.meals.filter((meal) => meal.user_id === data.user.id);
  const ownedMealIds = new Set(meals.map((meal) => meal.id));
  const loggedDates = new Set<string>();
  const plannedIds = new Set<string>();
  const pendingIds = new Set<string>();

  for (const portion of data.nutritionPlan.portions) {
    plannedIds.add(portion.originMealId);
    for (const allocation of portion.allocations) {
      if (allocation.units <= 0) continue;
      plannedIds.add(allocation.mealId);
      pendingIds.add(allocation.mealId);
    }
  }
  for (const item of data.mealItems) {
    if (!ownedMealIds.has(item.meal_id)) continue;
    if (item.logged_at && Number.isFinite(Date.parse(item.logged_at))) {
      const loggedDate = toLocalDateKey(item.logged_at);
      if (weekDates.has(loggedDate)) loggedDates.add(loggedDate);
    }
    if (item.allocation_meal_id) plannedIds.add(item.allocation_meal_id);
  }
  const planned = meals.filter(
    (meal) => weekDates.has(meal.date) && plannedIds.has(meal.id)
  );
  const handled = planned.filter(
    (meal) =>
      !pendingIds.has(meal.id) ||
      meal.status === 'SKIPPED' ||
      meal.status === 'MISSING'
  ).length;
  return {
    daysWithMealLogs: loggedDates.size,
    plannedMeals: { handled, total: planned.length }
  };
}

export function getWeeklySummary(data: WeeklyData, now = new Date()) {
  const throughDate = toLocalDateKey(now);
  const elapsedDays = ((getWorkoutDateWeekday(throughDate)! + 6) % 7) + 1;
  const fromDate = shiftDateKey(throughDate, 1 - elapsedDays);
  const weekDates = new Set(
    Array.from({ length: elapsedDays }, (_, index) =>
      shiftDateKey(fromDate, index)
    )
  );
  const logged = getLoggedWorkoutSessions(
    data.workoutHistory,
    data.setHistory,
    data.user.id,
    now
  );
  const completedWorkouts = logged.filter((session) =>
    weekDates.has(toLocalDateKey(session.start_time))
  ).length;

  const weights = new Map<string, number>();
  for (const log of data.weightLogs) {
    if (
      log.user_id === data.user.id &&
      weekDates.has(log.date) &&
      Number.isFinite(log.weight) &&
      log.weight > 0
    ) {
      weights.set(log.date, log.weight);
    }
  }
  const weighInDates = [...weights.keys()].sort();
  const first = weighInDates[0];
  const last = weighInDates.at(-1);
  const weightDelta =
    first && last && first !== last
      ? weights.get(last)! - weights.get(first)!
      : null;

  return {
    fromDate,
    throughDate,
    elapsedDays,
    completedWorkouts,
    weightDelta,
    repImprovements: getRepImprovements(logged, data, fromDate),
    ...getMealLogCoverage(data, weekDates)
  };
}
