import type {
  WorkoutExercise,
  WorkoutSession,
  WorkoutSet
} from '../../tracker/model/types';
import {
  isValidProgressionIncrement,
  isValidSetInput
} from './workout-validation';
import { getSessionExerciseId } from './workout-plans';

type ProgressionContext = {
  activeSession: WorkoutSession | null;
  activeSets: WorkoutSet[];
  workoutHistory: WorkoutSession[];
  setHistory: WorkoutSet[];
};

function plannedSetsFor(
  sets: WorkoutSet[],
  sessionId: string,
  exerciseId: string
) {
  return sets
    .filter(
      (set) =>
        set.session_id === sessionId &&
        set.workout_exercise_id === exerciseId &&
        !set.is_extra
    )
    .sort((a, b) => a.set_number - b.set_number);
}

export function getProgressionSuggestion(
  plan: WorkoutExercise,
  context: ProgressionContext
) {
  const { activeSession, activeSets, workoutHistory, setHistory } = context;
  const {
    progression_increment_kg: increment,
    planned_sets: count,
    rep_range_min: min,
    rep_range_max: max
  } = plan;
  if (
    activeSession?.status !== 'IN_PROGRESS' ||
    activeSession.workout_day_id !== plan.workout_day_id ||
    plan.is_active === false ||
    !isValidProgressionIncrement(increment) ||
    min < 1
  )
    return null;
  if (
    activeSets.some(
      (set) =>
        set.session_id === activeSession.id &&
        set.workout_exercise_id === plan.id &&
        set.status === 'COMPLETED'
    )
  )
    return null;
  const exerciseId = getSessionExerciseId(activeSession, plan);

  const current = plannedSetsFor(activeSets, activeSession.id, plan.id);
  if (
    current.length !== count ||
    current.some(
      (set, index) => set.status !== 'PLANNED' || set.set_number !== index + 1
    )
  ) {
    return null;
  }

  const sessionsWithSets = new Set(
    setHistory
      .filter((set) => set.workout_exercise_id === plan.id)
      .map((set) => set.session_id)
  );
  const activeStart = Date.parse(activeSession.start_time);
  let latest: WorkoutSession | undefined;
  let latestStart = -Infinity;
  for (const session of workoutHistory) {
    if (
      session.status !== 'COMPLETED' ||
      session.user_id !== activeSession.user_id ||
      session.workout_day_id !== plan.workout_day_id ||
      getSessionExerciseId(session, plan) !== exerciseId ||
      !(
        session.loaded_planned_exercises?.includes(plan.id) ||
        sessionsWithSets.has(session.id)
      )
    )
      continue;
    const start = Date.parse(session.start_time);
    if (start >= latestStart && start <= activeStart) {
      latest = session;
      latestStart = start;
    }
  }
  if (!latest) return null;

  const previous = plannedSetsFor(setHistory, latest.id, plan.id).filter(
    (set) => set.set_number <= count
  );
  const baseWeight = previous[0]?.weight;
  if (
    baseWeight === undefined ||
    baseWeight <= 0 ||
    previous.length !== count ||
    previous.some(
      (set, index) =>
        set.status !== 'COMPLETED' ||
        set.set_number !== index + 1 ||
        set.weight !== baseWeight ||
        !isValidSetInput(set.weight, set.reps) ||
        set.reps < min
    )
  )
    return null;

  const increaseWeight = previous.every((set) => set.reps >= max);
  const weight = increaseWeight
    ? Number((baseWeight + increment).toFixed(2))
    : baseWeight;
  if (!Number.isFinite(weight) || (increaseWeight && weight <= baseWeight))
    return null;

  const sets = current.map((set, index) => ({
    id: set.id,
    reps: increaseWeight ? min : Math.min(previous[index]!.reps + 1, max)
  }));
  if (
    current.every(
      (set, index) => set.weight === weight && set.reps === sets[index]!.reps
    )
  )
    return null;

  return { increaseWeight, weight, sets };
}
