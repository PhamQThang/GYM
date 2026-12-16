import type {
  WorkoutHistoryData,
  WorkoutSession,
  WorkoutSet
} from '../../tracker/model/types';
import { getWorkoutSetExerciseId } from '../../workout/model/workout-plans';

const localDateKey = new Intl.DateTimeFormat('sv-SE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

export function getWorkoutDateKey(date: Date): string {
  return localDateKey.format(date);
}

interface WorkoutHistorySource {
  workoutHistory: readonly WorkoutSession[];
  setHistory: readonly WorkoutSet[];
  activeSession: WorkoutSession | null;
  activeSets: readonly WorkoutSet[];
}

export interface WorkoutHistoryEntry {
  session: WorkoutSession;
  completedSets: WorkoutSet[];
  dateKey: string;
  totalVolume: number;
}

export function getWorkoutHistoryEntries({
  workoutHistory,
  setHistory,
  activeSession,
  activeSets
}: WorkoutHistorySource): WorkoutHistoryEntry[] {
  const setsBySession = new Map<string, WorkoutSet[]>();
  for (const set of setHistory) {
    if (set.status !== 'COMPLETED') continue;
    const sets = setsBySession.get(set.session_id);
    if (sets) sets.push(set);
    else setsBySession.set(set.session_id, [set]);
  }

  const entries = workoutHistory
    .filter((session) => session.status === 'COMPLETED')
    .map((session) => ({
      session,
      completedSets: setsBySession.get(session.id) ?? [],
      dateKey: getWorkoutDateKey(new Date(session.start_time)),
      totalVolume: session.total_volume
    }));

  if (
    activeSession &&
    activeSession.status !== 'COMPLETED' &&
    !entries.some(({ session }) => session.id === activeSession.id)
  ) {
    const completedSets = activeSets.filter(
      (set) => set.session_id === activeSession.id && set.status === 'COMPLETED'
    );
    if (completedSets.length > 0) {
      entries.push({
        session: activeSession,
        completedSets,
        dateKey: getWorkoutDateKey(new Date(activeSession.start_time)),
        totalVolume: Math.round(
          completedSets.reduce((total, set) => total + set.weight * set.reps, 0)
        )
      });
    }
  }

  return entries.sort(
    (a, b) =>
      Date.parse(b.session.start_time) - Date.parse(a.session.start_time)
  );
}

export function getWorkoutExerciseGroups(
  { session, completedSets }: WorkoutHistoryEntry,
  workoutExercises: WorkoutHistoryData['workoutExercises'],
  exercises: WorkoutHistoryData['exercises']
) {
  const groups = new Map<string, WorkoutSet[]>();
  for (const set of completedSets) {
    const sets = groups.get(set.workout_exercise_id);
    if (sets) sets.push(set);
    else groups.set(set.workout_exercise_id, [set]);
  }

  return [...groups.entries()]
    .sort((a, b) => (a[1][0]?.set_number ?? 0) - (b[1][0]?.set_number ?? 0))
    .map(([slotId, sets]) => {
      const slot = workoutExercises.find(({ id }) => id === slotId);
      const exerciseId = getWorkoutSetExerciseId(
        sets[0]!,
        session,
        slot?.exercise_id
      );
      const exercise = exercises.find(({ id }) => id === exerciseId);
      const originalName =
        exercise && exerciseId !== slot?.exercise_id
          ? exercises.find(({ id }) => id === slot?.exercise_id)?.name
          : undefined;

      return {
        slotId,
        exerciseName: exercise?.name ?? 'Bài tập',
        muscleGroup: exercise?.primary_muscle,
        originalName,
        sets: sets.sort((a, b) => a.set_number - b.set_number)
      };
    });
}
