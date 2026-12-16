import { describe, expect, it } from 'vitest';
import {
  getWorkoutExerciseGroups,
  getWorkoutHistoryEntries
} from '@/src/features/history/model/workout-history';
import type {
  WorkoutSession,
  WorkoutSet
} from '@/src/features/tracker/model/types';

const startTime = new Date(2026, 11, 9, 23, 55).toISOString();
const endTime = new Date(2026, 11, 10, 0, 10).toISOString();
const draft: WorkoutSession = {
  id: 'session-1',
  user_id: 'test-user',
  workout_day_id: 'test-day',
  start_time: startTime,
  status: 'IN_PROGRESS',
  total_volume: 0
};
const completedSet: WorkoutSet = {
  id: 'set-1',
  session_id: draft.id,
  workout_exercise_id: 'slot-1',
  set_number: 1,
  weight: 40,
  reps: 8,
  status: 'COMPLETED'
};
const plannedSet: WorkoutSet = {
  ...completedSet,
  id: 'set-2',
  set_number: 2,
  status: 'PLANNED'
};
const completedSession: WorkoutSession = {
  ...draft,
  status: 'COMPLETED',
  end_time: endTime,
  total_volume: 320
};

it('groups recorded sets in order under the actual substituted exercise', () => {
  const secondSet = {
    ...completedSet,
    id: 'second',
    set_number: 2,
    weight: 35
  };
  const groups = getWorkoutExerciseGroups(
    {
      session: {
        ...completedSession,
        exercise_substitutions: { 'slot-1': 'replacement' }
      },
      completedSets: [secondSet, completedSet],
      dateKey: '2026-12-09',
      totalVolume: 600
    },
    [{ id: 'slot-1', exercise_id: 'original' }],
    [
      { id: 'original', name: 'Đẩy ngực', primary_muscle: 'Ngực' },
      { id: 'replacement', name: 'Ép ngực', primary_muscle: 'Ngực' }
    ]
  );

  expect(groups).toEqual([
    {
      slotId: 'slot-1',
      exerciseName: 'Ép ngực',
      originalName: 'Đẩy ngực',
      muscleGroup: 'Ngực',
      sets: [completedSet, secondSet]
    }
  ]);
});

describe('getWorkoutHistoryEntries', () => {
  it('omits a started session without a completed set', () => {
    expect(
      getWorkoutHistoryEntries({
        workoutHistory: [],
        setHistory: [],
        activeSession: draft,
        activeSets: [
          plannedSet,
          { ...plannedSet, id: 'set-3', status: 'SKIPPED' }
        ]
      })
    ).toEqual([]);
  });

  it.each(['IN_PROGRESS', 'REVIEWING'] as const)(
    'includes only completed sets for an active %s session',
    (status) => {
      const session = { ...draft, status };
      expect(
        getWorkoutHistoryEntries({
          workoutHistory: [],
          setHistory: [],
          activeSession: session,
          activeSets: [
            plannedSet,
            completedSet,
            { ...completedSet, id: 'other-set', session_id: 'other-session' }
          ]
        })
      ).toEqual([
        {
          session,
          dateKey: '2026-12-09',
          completedSets: [completedSet],
          totalVolume: 320
        }
      ]);
    }
  );

  it('keeps the local start day when the session ends after midnight', () => {
    const [entry] = getWorkoutHistoryEntries({
      workoutHistory: [completedSession],
      setHistory: [completedSet],
      activeSession: null,
      activeSets: []
    });
    expect(entry).toEqual({
      session: completedSession,
      dateKey: '2026-12-09',
      completedSets: [completedSet],
      totalVolume: 320
    });
  });

  it('prefers the recorded session and its sets when the draft has the same ID', () => {
    const [entry, duplicate] = getWorkoutHistoryEntries({
      workoutHistory: [completedSession],
      setHistory: [completedSet],
      activeSession: draft,
      activeSets: [{ ...completedSet, weight: 80 }]
    });
    expect(duplicate).toBeUndefined();
    expect(entry?.session).toBe(completedSession);
    expect(entry?.completedSets).toEqual([completedSet]);
  });

  it('preserves legacy saved sessions with no completed sets', () => {
    const session = { ...completedSession, total_volume: 0 };
    expect(
      getWorkoutHistoryEntries({
        workoutHistory: [session],
        setHistory: [plannedSet],
        activeSession: null,
        activeSets: []
      })
    ).toEqual([
      { session, dateKey: '2026-12-09', completedSets: [], totalVolume: 0 }
    ]);
  });
});
