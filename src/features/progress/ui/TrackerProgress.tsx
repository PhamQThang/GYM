import { useTrackerStore } from '../../tracker/model/tracker-store';
import { exportWeightCSV } from '../../tracker/model/data-management';
import { getTrackerDisplayUser } from '../../tracker/model/analytics';
import Progress from './Progress';

export default function TrackerProgress() {
  const user = useTrackerStore((s) => s.user);
  const weightLogs = useTrackerStore((s) => s.weightLogs);
  const mealItems = useTrackerStore((s) => s.mealItems);
  const logWeight = useTrackerStore((s) => s.logWeight);
  const workoutHistory = useTrackerStore((s) => s.workoutHistory);
  const setHistory = useTrackerStore((s) => s.setHistory);
  const workoutExercises = useTrackerStore((s) => s.workoutExercises);
  const exercises = useTrackerStore((s) => s.exercises);

  return (
    <Progress
      {...{
        weightLogs,
        mealItems,
        workoutHistory,
        setHistory,
        workoutExercises,
        exercises
      }}
      user={getTrackerDisplayUser(user)}
      onLogWeight={logWeight}
      onExport={() => exportWeightCSV(weightLogs)}
    />
  );
}
