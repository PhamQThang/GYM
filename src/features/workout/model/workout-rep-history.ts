import type {
  WorkoutExercise,
  WorkoutSession,
  WorkoutSet
} from '../../tracker/model/types';
import { getWorkoutSetExerciseId } from './workout-plans';

export function formatSetPerformance(set: Pick<WorkoutSet, 'weight' | 'reps'>) {
  return `${set.weight.toLocaleString('vi-VN')} kg × ${set.reps}`;
}

function* completedSetsOfExercise(
  exerciseId: string,
  owner: string,
  sessions: WorkoutSession[],
  sets: WorkoutSet[],
  exercises: WorkoutExercise[]
) {
  const completed = new Map(
    sessions
      .filter(
        (session) => session.user_id === owner && session.status === 'COMPLETED'
      )
      .map((session) => [session.id, session])
  );
  const slots = new Map(
    exercises.map((exercise) => [exercise.id, exercise.exercise_id])
  );
  for (const set of sets) {
    const session = completed.get(set.session_id);
    if (
      session &&
      set.status === 'COMPLETED' &&
      getWorkoutSetExerciseId(
        set,
        session,
        slots.get(set.workout_exercise_id)
      ) === exerciseId
    ) {
      yield set;
    }
  }
}

export function findLastSessionSets(
  exerciseId: string,
  owner: string,
  sessions: WorkoutSession[],
  sets: WorkoutSet[],
  exercises: WorkoutExercise[],
  preferredSlotId?: string
) {
  const setsBySession = new Map<string, WorkoutSet[]>();
  for (const set of completedSetsOfExercise(
    exerciseId,
    owner,
    sessions,
    sets,
    exercises
  )) {
    const sessionSets = setsBySession.get(set.session_id);
    if (sessionSets) sessionSets.push(set);
    else setsBySession.set(set.session_id, [set]);
  }
  const latest = sessions
    .filter((session) => setsBySession.has(session.id))
    .reverse()
    .sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time))[0];
  if (!latest) return [];

  const sessionSets = setsBySession.get(latest.id)!;
  const slot =
    sessionSets.find((set) => set.workout_exercise_id === preferredSlotId) ??
    sessionSets[0]!;
  return sessionSets
    .filter((set) => set.workout_exercise_id === slot.workout_exercise_id)
    .sort((a, b) => a.set_number - b.set_number);
}

export function getBestRepsByWeight(
  exerciseId: string,
  owner: string,
  sessions: WorkoutSession[],
  sets: WorkoutSet[],
  exercises: WorkoutExercise[]
) {
  const best = new Map<number, number>();

  for (const set of completedSetsOfExercise(
    exerciseId,
    owner,
    sessions,
    sets,
    exercises
  )) {
    best.set(set.weight, Math.max(best.get(set.weight) ?? 0, set.reps));
  }

  return best;
}
