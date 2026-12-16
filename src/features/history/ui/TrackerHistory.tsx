import { useTrackerStore } from '../../tracker/model/tracker-store';
import { getWorkoutHistoryEntries } from '../model/workout-history';
import WorkoutHistory from './WorkoutHistory';

export default function TrackerHistory() {
  const workoutHistory = useTrackerStore((state) => state.workoutHistory);
  const setHistory = useTrackerStore((state) => state.setHistory);
  const activeSession = useTrackerStore((state) => state.activeSession);
  const activeSets = useTrackerStore((state) => state.activeSets);
  const workoutDays = useTrackerStore((state) => state.workoutDays);
  const workoutExercises = useTrackerStore((state) => state.workoutExercises);
  const exercises = useTrackerStore((state) => state.exercises);
  return (
    <WorkoutHistory
      entries={getWorkoutHistoryEntries({
        workoutHistory,
        setHistory,
        activeSession,
        activeSets
      })}
      setHistory={setHistory}
      workoutDays={workoutDays}
      workoutExercises={workoutExercises}
      exercises={exercises}
    />
  );
}
