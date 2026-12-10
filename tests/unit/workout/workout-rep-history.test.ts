import { expect, it } from 'vitest';
import { SEED_WORKOUT_EXERCISES } from '@/src/features/tracker/model/seed';
import type {
  WorkoutSession,
  WorkoutSet
} from '@/src/features/tracker/model/types';
import { getBestRepsByWeight } from '@/src/features/workout/model/workout-rep-history';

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
