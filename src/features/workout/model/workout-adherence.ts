import type {
  WorkoutExercise,
  WorkoutSession,
  WorkoutSet
} from '../../tracker/model/types';

export function getPlannedSetCounts(
  dayId: string,
  exercises: WorkoutExercise[]
): Record<string, number> {
  return Object.fromEntries(
    exercises
      .filter(
        (exercise) =>
          exercise.workout_day_id === dayId && exercise.is_active !== false
      )
      .map((exercise) => [exercise.id, exercise.planned_sets])
  );
}

export function getWorkoutAdherence(
  session: WorkoutSession,
  sets: WorkoutSet[]
) {
  if (!session.planned_set_counts) return null;

  const completedBySlot = new Map<string, number>();
  for (const set of sets) {
    if (
      set.session_id === session.id &&
      set.status === 'COMPLETED' &&
      !set.is_extra
    ) {
      const slot = set.workout_exercise_id;
      completedBySlot.set(slot, (completedBySlot.get(slot) ?? 0) + 1);
    }
  }

  let planned = 0;
  let completed = 0;
  for (const [slot, count] of Object.entries(session.planned_set_counts)) {
    planned += count;
    completed += Math.min(count, completedBySlot.get(slot) ?? 0);
  }

  return planned > 0
    ? { planned, completed, percent: Math.round((completed / planned) * 100) }
    : null;
}
