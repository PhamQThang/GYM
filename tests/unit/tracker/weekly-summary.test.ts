import { describe, expect, it } from 'vitest';
import { getWeeklySummary } from '@/src/features/overview/model/weekly-summary';
import {
  applyMealAction,
  buildDailyPlan,
  emptyNutritionPlan,
  mealGrams,
  type NutritionData
} from '@/src/features/nutrition/model/meal-planning';
import { createPersonalMealPrep } from '@/src/features/nutrition/model/meal-prep';
import type {
  WeightLog,
  WorkoutSession,
  WorkoutSet
} from '@/src/features/tracker/model/types';

const now = new Date('2026-12-09T05:00:00Z');
const owner = 'owner';
const empty = {
  workoutHistory: [],
  setHistory: [],
  workoutExercises: [{ id: 'slot', exercise_id: 'press' }],
  mealItems: [],
  meals: [],
  nutritionPlan: emptyNutritionPlan(),
  weightLogs: [],
  user: { id: owner }
};
const session = (
  id: string,
  start_time: string,
  updates: Partial<WorkoutSession> = {}
): WorkoutSession => ({
  id,
  start_time,
  user_id: owner,
  workout_day_id: 'day',
  status: 'COMPLETED',
  total_volume: 0,
  ...updates
});
const set = (
  session_id: string,
  weight: number,
  reps: number,
  extra: Partial<WorkoutSet> = {}
): WorkoutSet => ({
  id: session_id + weight + reps,
  session_id,
  weight,
  reps,
  workout_exercise_id: 'slot',
  set_number: 1,
  status: 'COMPLETED',
  ...extra
});

describe('weekly tracker summary', () => {
  it('counts completed, logged workouts across the Vietnam Monday boundary', () => {
    const workouts = [
      session('sunday', '2026-12-06T16:59:00Z'),
      session('monday', '2026-12-06T17:01:00Z'),
      session('draft', '2026-12-06T17:30:00Z', { status: 'REVIEWING' }),
      session('empty', '2026-12-08T05:00:00Z'),
      session('foreign', '2026-12-09T04:00:00Z', { user_id: 'other' }),
      session('future', '2026-12-09T06:00:00Z')
    ];
    const setHistory = workouts.map((row) =>
      set(row.id, 50, 8, row.id === 'empty' ? { status: 'SKIPPED' } : {})
    );
    const summary = getWeeklySummary(
      { ...empty, workoutHistory: workouts, setHistory },
      now
    );
    expect(summary).toMatchObject({
      fromDate: '2026-12-07',
      throughDate: '2026-12-09',
      completedWorkouts: 1,
      elapsedDays: 3
    });
    expect(
      getWeeklySummary(empty, new Date('2027-01-03T17:01:00Z'))
    ).toMatchObject({
      fromDate: '2027-01-04',
      throughDate: '2027-01-04',
      elapsedDays: 1
    });
  });

  it('uses exact loads and actual exercise IDs, with the best preweek or first comparable session as baseline', () => {
    const older = session('older', '2026-12-04T05:00:00Z');
    const replacement = session('replacement', '2026-12-05T05:00:00Z', {
      exercise_substitutions: { slot: 'machine' }
    });
    const monday = session('monday', '2026-12-07T05:00:00Z');
    const tuesday = session('tuesday', '2026-12-08T05:00:00Z');
    const wednesday = session('wednesday', '2026-12-09T04:00:00Z');
    const result = getWeeklySummary(
      {
        ...empty,
        workoutHistory: [wednesday, older, replacement, tuesday, monday],
        setHistory: [
          set('older', 50, 8),
          set('older', 50, 7),
          set('replacement', 35, 9),
          set('monday', 50, 10),
          set('monday', 52.5, 8),
          set('monday', 52.5, 12),
          set('monday', 52.51, 20),
          set('tuesday', 52.5, 13),
          set('tuesday', 50, 11, { status: 'SKIPPED' }),
          set('wednesday', 35, 11, { exercise_id: 'machine' }),
          set('wednesday', 35, 15)
        ]
      },
      now
    );
    expect(result.repImprovements).toHaveLength(3);
    expect(result.repImprovements).toEqual(
      expect.arrayContaining([
        { exerciseId: 'press', weight: 50, previousReps: 8, reps: 10 },
        { exerciseId: 'press', weight: 52.5, previousReps: 12, reps: 13 },
        { exerciseId: 'machine', weight: 35, previousReps: 9, reps: 11 }
      ])
    );
  });

  it('distinguishes days with logs from planned meals that are fully handled', () => {
    const monday = '2026-12-07',
      tuesday = '2026-12-08';
    const plan: NutritionData = {
      mealTemplates: [],
      meals: [],
      mealItems: [],
      nutritionPlan: {
        ...emptyNutritionPlan(),
        setup: createPersonalMealPrep([])
      }
    };
    const initial = buildDailyPlan(
      buildDailyPlan(plan, owner, monday),
      owner,
      tuesday
    );
    const [breakfast, lunch, dinner, tuesdayBreakfast] = initial.meals.map(
      (meal) => meal.id
    );
    const time = '2026-12-07T05:00:00Z';
    let data = applyMealAction(initial, {
      type: 'move',
      from: breakfast!,
      to: dinner!
    });
    data = applyMealAction(data, {
      type: 'eat',
      mealId: lunch!,
      key: 'lunch',
      timestamp: time,
      portions: mealGrams(data, lunch!)
    });
    data = applyMealAction(data, {
      type: 'close',
      mealId: dinner!,
      status: 'MISSING'
    });
    data = applyMealAction(data, {
      type: 'manual',
      mealId: tuesdayBreakfast!,
      key: 'outside',
      timestamp: '2026-12-08T05:00:00Z',
      name: 'Món thêm',
      macros: { calories: 200, protein: null, carbs: null, fat: null }
    });
    expect(getWeeklySummary({ ...empty, ...data }, now)).toMatchObject({
      daysWithMealLogs: 2,
      elapsedDays: 3,
      plannedMeals: { handled: 3, total: 6 }
    });
  });

  it('shows weight change only between two valid dates in the current week', () => {
    const weight = (date: string, kg: number, user_id = owner): WeightLog => ({
      id: date + kg,
      date,
      weight: kg,
      user_id
    });
    const old = weight('2026-12-06', 73);
    const first = weight('2026-12-07', 72);
    const sameDay = weight('2026-12-07', 71.5);
    const last = weight('2026-12-09', 71);
    const future = weight('2026-12-10', 50);
    expect(
      getWeeklySummary(
        { ...empty, weightLogs: [old, first, sameDay, future] },
        now
      ).weightDelta
    ).toBeNull();
    expect(
      getWeeklySummary(
        {
          ...empty,
          weightLogs: [
            last,
            old,
            first,
            sameDay,
            future,
            weight('2026-12-08', 85, 'other')
          ]
        },
        now
      ).weightDelta
    ).toBe(-0.5);
    expect(getWeeklySummary(empty, now)).toMatchObject({
      completedWorkouts: 0,
      repImprovements: [],
      daysWithMealLogs: 0,
      plannedMeals: { handled: 0, total: 0 },
      weightDelta: null
    });
  });

  it('uses the logged date of a legacy meal across the Vietnam week boundary', () => {
    const result = getWeeklySummary(
      {
        ...empty,
        meals: [
          {
            id: 'sunday-meal',
            user_id: owner,
            date: '2026-12-06',
            template_id: 'old-template',
            name: 'Bữa tối',
            scheduled_time: '20:00',
            description: '',
            status: 'CONSUMED'
          }
        ],
        mealItems: [
          {
            id: 'item',
            meal_id: 'sunday-meal',
            name: 'Món ghi muộn',
            calories: 100,
            protein: 3,
            carbs: 10,
            fat: 0,
            logged_at: '2026-12-06T17:01:00Z'
          }
        ]
      },
      now
    );
    expect(result.daysWithMealLogs).toBe(1);
  });
});
