import type { WorkoutSession, WorkoutSet } from '../../tracker/model/types';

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
  const localDateKey = new Intl.DateTimeFormat('sv-SE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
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
      dateKey: localDateKey.format(new Date(session.start_time)),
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
        dateKey: localDateKey.format(new Date(activeSession.start_time)),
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
