import { expect, it } from 'vitest';
import { SEED_WORKOUT_EXERCISES } from '@/src/features/tracker/model/seed';
import type {
  WorkoutSession,
  WorkoutSet
} from '@/src/features/tracker/model/types';
import {
  findLastSessionSets,
  formatSetPerformance,
  getBestRepsByWeight
} from '@/src/features/workout/model/workout-rep-history';

it('shows each completed set in order for the actual exercise, including repeated loads and zero', () => {
  const slot = SEED_WORKOUT_EXERCISES[0]!;
  const session: WorkoutSession = {
    id: 'original',
    user_id: 'owner',
    workout_day_id: slot.workout_day_id,
    start_time: '2026-12-01T05:00:00Z',
    status: 'COMPLETED',
    total_volume: 0
  };
  const replacement = {
    ...session,
    id: 'substituted',
    start_time: '2026-12-02T05:00:00Z',
    exercise_substitutions: { [slot.id]: 'replacement' }
  };
  const first: WorkoutSet = {
    id: 'first',
    session_id: session.id,
    workout_exercise_id: slot.id,
    set_number: 1,
    weight: 20,
    reps: 5,
    status: 'COMPLETED'
  };
  const sets: WorkoutSet[] = [
    { ...first, id: 'third', set_number: 3, weight: 18, reps: 8 },
    { ...first, id: 'bodyweight', session_id: replacement.id, weight: 0 },
    first,
    { ...first, id: 'second', set_number: 2, weight: 18, reps: 6 },
    { ...first, id: 'skipped', set_number: 4, status: 'SKIPPED' }
  ];
  const previous = (exerciseId: string) =>
    findLastSessionSets(
      exerciseId,
      'owner',
      [session, replacement],
      sets,
      [slot],
      slot.id
    );

  expect(previous('untrained')).toEqual([]);
  expect(previous(slot.exercise_id).map((set) => set.set_number)).toEqual([
    1, 2, 3
  ]);
  expect(previous(slot.exercise_id).map(formatSetPerformance)).toEqual([
    '20 kg × 5',
    '18 kg × 6',
    '18 kg × 8'
  ]);
  expect(previous('replacement').map(formatSetPerformance)).toEqual([
    '0 kg × 5'
  ]);
});

it('looks up the highest repetitions at the exact load, for the actual exercise and owner', () => {
  const slot = SEED_WORKOUT_EXERCISES[0]!;
  const session = (id: string, user_id = 'owner'): WorkoutSession => ({
    id,
    user_id,
    workout_day_id: slot.workout_day_id,
    start_time: '2026-11-26T05:00:00.000Z',
    status: 'COMPLETED',
    total_volume: 0
  });
  const set = (
    session_id: string,
    weight: number,
    reps: number,
    updates: Partial<WorkoutSet> = {}
  ): WorkoutSet => ({
    id: `${session_id}-${weight}-${reps}`,
    session_id,
    workout_exercise_id: slot.id,
    set_number: 1,
    weight,
    reps,
    status: 'COMPLETED',
    ...updates
  });
  const result = getBestRepsByWeight(
    slot.exercise_id,
    'owner',
    [
      session('older'),
      session('latest'),
      session('foreign', 'someone-else'),
      { ...session('active'), status: 'IN_PROGRESS' }
    ],
    [
      set('older', 40, 12),
      set('latest', 40, 8),
      set('latest', 42.5, 9),
      set('latest', 40, 15, { exercise_id: 'replacement' }),
      set('foreign', 40, 17),
      set('active', 40, 18),
      set('latest', 40, 19, { status: 'SKIPPED' })
    ],
    [slot]
  );
  expect([...result.entries()]).toEqual([
    [40, 12],
    [42.5, 9]
  ]);
  expect(result.get(41)).toBeUndefined();
});
