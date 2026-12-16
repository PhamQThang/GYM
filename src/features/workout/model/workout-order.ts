import type { WorkoutExercise, WorkoutSet } from '../../tracker/model/types';

export function getOrderedWorkoutExercises<
  T extends Pick<WorkoutExercise, 'id' | 'order_index'>
>(
  exercises: readonly T[],
  loadedExerciseIds: readonly string[] | undefined,
  activeSets: readonly Pick<WorkoutSet, 'workout_exercise_id' | 'status'>[]
): T[] {
  const loaded = new Set(loadedExerciseIds);
  const withPendingSets = new Set(
    activeSets
      .filter((set) => set.status === 'PLANNED')
      .map((set) => set.workout_exercise_id)
  );
  const pending: T[] = [];
  const processed: T[] = [];
  const planOrder = [...exercises].sort(
    (a, b) => a.order_index - b.order_index
  );

  for (const exercise of planOrder) {
    if (loaded.has(exercise.id) && !withPendingSets.has(exercise.id)) {
      processed.push(exercise);
    } else {
      pending.push(exercise);
    }
  }

  return [...pending, ...processed];
}
