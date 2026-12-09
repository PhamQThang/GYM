import type { WorkoutExercise, WorkoutSession, WorkoutSet } from '../../tracker/model/types';

export function getBestRepsByWeight(
  exerciseId: string,
  owner: string,
  sessions: WorkoutSession[],
  sets: WorkoutSet[],
  exercises: WorkoutExercise[],
) {
  const completed = new Map(sessions
    .filter(session => session.user_id === owner && session.status === 'COMPLETED')
    .map(session => [session.id, session]));
  const slots = new Map(exercises.map(exercise => [exercise.id, exercise.exercise_id]));
  const best = new Map<number, number>();

  for (const set of sets) {
    const session = completed.get(set.session_id);
    if (!session || set.status !== 'COMPLETED') continue;
    const actual = set.exercise_id ?? session.exercise_substitutions?.[set.workout_exercise_id]
      ?? slots.get(set.workout_exercise_id);
    if (actual !== exerciseId) continue;
    best.set(set.weight, Math.max(best.get(set.weight) ?? 0, set.reps));
  }

  return best;
}
