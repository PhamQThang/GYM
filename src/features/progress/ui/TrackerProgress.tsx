import { useTrackerStore } from '../../tracker/model/tracker-store';
import { exportWeightCSV } from '../../tracker/model/data-management';
import { getTrackerDisplayUser } from '../../tracker/model/analytics';
import { showToast } from '../../../shared/lib/toast';
import Progress from './Progress';

export default function TrackerProgress() {
  const user = useTrackerStore((s) => s.user);
  const weightLogs = useTrackerStore((s) => s.weightLogs);
  const mealItems = useTrackerStore((s) => s.mealItems);
  const logWeight = useTrackerStore((s) => s.logWeight);
  const activeSession = useTrackerStore((s) => s.activeSession);
  const activeSets = useTrackerStore((s) => s.activeSets);
  const workoutHistory = useTrackerStore((s) => s.workoutHistory);
  const setHistory = useTrackerStore((s) => s.setHistory);
  const workoutExercises = useTrackerStore((s) => s.workoutExercises);
  const exercises = useTrackerStore((s) => s.exercises);

  function downloadWeightHistory() {
    if (!weightLogs.length) {
      showToast('Chưa có dữ liệu cân nặng để xuất.', 'info');
      return;
    }
    try {
      exportWeightCSV(weightLogs);
      showToast('Đã tạo tệp lịch sử cân nặng.');
    } catch {
      showToast('Không thể tạo tệp lịch sử cân nặng.', 'error');
    }
  }

  return (
    <Progress
      {...{
        weightLogs,
        mealItems,
        activeSession,
        activeSets,
        workoutHistory,
        setHistory,
        workoutExercises,
        exercises
      }}
      user={getTrackerDisplayUser(user)}
      onLogWeight={logWeight}
      onExport={downloadWeightHistory}
    />
  );
}
