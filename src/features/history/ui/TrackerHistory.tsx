import { useTrackerStore } from '../../tracker/model/tracker-store';
import WorkoutHistory from './WorkoutHistory';

export default function TrackerHistory() {
  const workoutHistory = useTrackerStore((state) => state.workoutHistory);
  const setHistory = useTrackerStore((state) => state.setHistory);
  const workoutDays = useTrackerStore((state) => state.workoutDays);
  const workoutExercises = useTrackerStore((state) => state.workoutExercises);
  const exercises = useTrackerStore((state) => state.exercises);
  return (
    <WorkoutHistory
      {...{
        workoutHistory,
        setHistory,
        workoutDays,
        workoutExercises,
        exercises
      }}
    />
  );
}
