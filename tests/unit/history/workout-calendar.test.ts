import { expect, it } from 'vitest';
import {
  getWorkoutCalendarMonth,
  shiftWorkoutMonth
} from '@/src/features/history/model/workout-calendar';
import { getWorkoutHistoryEntries } from '@/src/features/history/model/workout-history';
import type {
  WorkoutSession,
  WorkoutSet
} from '@/src/features/tracker/model/types';

it.each([
  ['2024-02', 29, 3],
  ['2025-02', 28, 5],
  ['2024-12', 31, 6]
])(
  'lists every date of %s with Monday as the first weekday',
  (month, dayCount, leadingDays) => {
    const result = getWorkoutCalendarMonth(month, []);
    expect(result.leadingDays).toBe(leadingDays);
    expect(result.days.map(({ dateKey }) => dateKey)).toEqual(
      Array.from(
        { length: dayCount },
        (_, index) => month + '-' + String(index + 1).padStart(2, '0')
      )
    );
  }
);

it('navigates in both directions across the new year', () => {
  expect(shiftWorkoutMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftWorkoutMonth('2027-01', -1)).toBe('2026-12');
});

const startTime = new Date(2024, 1, 29, 12).toISOString();
const storedSession: WorkoutSession = {
  id: 'saved',
  user_id: 'user',
  workout_day_id: 'plan',
  start_time: startTime,
  end_time: startTime,
  status: 'COMPLETED',
  total_volume: 100
};
const otherMonth: WorkoutSession = {
  ...storedSession,
  id: 'march',
  start_time: new Date(2024, 2, 1, 12).toISOString(),
  end_time: new Date(2024, 2, 1, 12, 30).toISOString()
};
const draft: WorkoutSession = {
  id: 'active',
  user_id: 'user',
  workout_day_id: 'plan',
  start_time: startTime,
  status: 'IN_PROGRESS',
  total_volume: 0
};
const draftSet: WorkoutSet = {
  id: 'active-set',
  session_id: draft.id,
  workout_exercise_id: 'row',
  set_number: 1,
  weight: 10,
  reps: 10,
  status: 'COMPLETED'
};

it('counts both sessions on a date with a completed and an unfinished workout', () => {
  const entries = getWorkoutHistoryEntries({
    workoutHistory: [storedSession, otherMonth],
    setHistory: [],
    activeSession: draft,
    activeSets: [draftSet]
  });
  const month = getWorkoutCalendarMonth('2024-02', entries);

  expect(month.totalSessions).toBe(2);
  expect(month.days.at(-1)).toMatchObject({
    dateKey: '2024-02-29',
    hasUnfinishedWorkout: true,
    entries: [{ session: { id: 'saved' } }, { session: { id: 'active' } }]
  });
  expect(getWorkoutCalendarMonth('2024-03', entries).days[0]).toMatchObject({
    dateKey: '2024-03-01',
    hasUnfinishedWorkout: false,
    entries: [{ session: { id: 'march' } }]
  });
});

it('counts zero for a day with only an empty draft', () => {
  const entries = getWorkoutHistoryEntries({
    workoutHistory: [],
    setHistory: [],
    activeSession: draft,
    activeSets: [{ ...draftSet, status: 'PLANNED' }]
  });
  const month = getWorkoutCalendarMonth('2024-02', entries);

  expect(month.totalSessions).toBe(0);
  expect(month.days.at(-1)).toEqual({
    dateKey: '2024-02-29',
    hasUnfinishedWorkout: false,
    entries: []
  });
});
