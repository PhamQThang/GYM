import { useTrackerStore } from '../../tracker/model/tracker-store';
import type { TrackerSyncStatus } from '../../tracker/model/tracker-sync';
import {
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams
} from 'react-router-dom';
import Workout, { WorkoutStart } from './Workout';
import ActiveWorkoutHeader from './ActiveWorkoutHeader';
import ExerciseCard from './ExerciseCard';
import WorkoutSummary from './WorkoutSummary';
import TrackerProgramEditor from './TrackerProgramEditor';
import ExerciseLibrary from './ExerciseLibrary';
import { WorkoutPage } from './WorkoutPage';
import { ROUTES } from '../../../shared/routing/navigation';
import {
  getActiveWorkoutProgram,
  getProgramDays,
  getSessionExerciseId
} from '../model/workout-plans';
import { getSuggestedWorkoutDays } from '../model/workout-schedule';
import { useState } from 'react';

export default function TrackerWorkout({
  syncStatus
}: {
  syncStatus: TrackerSyncStatus;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  let subTab = 'active';
  if (pathname === ROUTES.workoutProgram) subTab = 'program';
  else if (pathname === ROUTES.workoutLibrary) subTab = 'library';

  const showSummary = searchParams.get('summary') === '1';

  const workoutDays = useTrackerStore((s) => s.workoutDays);
  const programs = useTrackerStore((s) => s.programs);
  const activeProgramId = useTrackerStore((s) => s.activeProgramId);
  const user = useTrackerStore((s) => s.user);
  const workoutHistory = useTrackerStore((s) => s.workoutHistory);
  const setHistory = useTrackerStore((s) => s.setHistory);
  const workoutScheduleOverrides = useTrackerStore(
    (s) => s.workoutScheduleOverrides
  );
  const activeSession = useTrackerStore((s) => s.activeSession);
  const startWorkout = useTrackerStore((s) => s.startWorkout);
  const endWorkout = useTrackerStore((s) => s.endWorkout);
  const activeSets = useTrackerStore((s) => s.activeSets);
  const workoutExercises = useTrackerStore((s) => s.workoutExercises);
  const exercises = useTrackerStore((s) => s.exercises);
  const addCustomExercise = useTrackerStore((s) => s.addCustomExercise);
  const hideExercise = useTrackerStore((s) => s.hideExercise);

  const [showConfirmEnd, setShowConfirmEnd] = useState(false);

  const handleFinishRequest = () => {
    const plannedCount = activeSets.filter(
      (s) => s.status === 'PLANNED'
    ).length;
    if (plannedCount > 0) {
      setShowConfirmEnd(true);
    } else {
      doEndWorkout();
    }
  };

  const doEndWorkout = () => {
    endWorkout();
    setShowConfirmEnd(false);
    setSearchParams({ summary: '1' });
  };

  if (activeSession?.status === 'REVIEWING' && !showSummary) {
    return <Navigate replace to={ROUTES.workout + '?summary=1'} />;
  }
  if (showSummary) {
    return (
      <WorkoutSummary
        syncStatus={syncStatus}
        onClose={() => setSearchParams({}, { replace: true })}
      />
    );
  }

  if (!activeSession) {
    const program = getActiveWorkoutProgram(programs, activeProgramId);
    const suggested = getSuggestedWorkoutDays(program, {
      user,
      workoutDays,
      workoutExercises,
      workoutScheduleOverrides,
      workoutHistory,
      setHistory,
      activeSession
    });
    return (
      <Workout>
        {subTab === 'active' && (
          <WorkoutStart
            workoutDays={getProgramDays(workoutDays, program?.id)}
            scheduleMode={program?.schedule_mode ?? 'weekly'}
            suggestedDays={new Set(suggested.map((day) => day.id))}
            exerciseCount={(dayId) =>
              workoutExercises.filter(
                (we) => we.workout_day_id === dayId && we.is_active !== false
              ).length
            }
            onStart={startWorkout}
            onOpenProgram={() => navigate(ROUTES.workoutProgram)}
            empty={
              <button
                type="button"
                onClick={() => navigate(ROUTES.workoutProgram)}
                className="rounded-lg border border-[var(--color-border)] px-4 py-2"
              >
                {program ? 'Thêm ngày tập' : 'Gợi ý giáo án'}
              </button>
            }
          />
        )}
        {subTab === 'program' && <TrackerProgramEditor />}
        {subTab === 'library' && (
          <ExerciseLibrary
            exercises={exercises}
            onAdd={addCustomExercise}
            onHide={hideExercise}
          />
        )}
      </Workout>
    );
  }

  // Find the active day config
  const activeDay = workoutDays.find(
    (d) => d.id === activeSession.workout_day_id
  );
  // Find all workout exercises for this day, sorted by order_index
  const sessionExercises = workoutExercises
    .filter(
      (we) => we.workout_day_id === activeDay?.id && we.is_active !== false
    )
    .sort((a, b) => a.order_index - b.order_index);

  return (
    <WorkoutPage>
      <ActiveWorkoutHeader
        workoutDay={activeDay}
        workoutName={activeSession.workout_day_name}
        programPhase={
          programs.find((program) => program.id === activeDay?.program_id)
            ?.phase
        }
        onFinish={handleFinishRequest}
      />

      {showConfirmEnd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-[var(--color-panel-bg)] border border-[var(--color-border)] rounded-2xl w-full max-w-sm p-6 shadow-2xl">
            <h3 className="text-xl font-bold mb-4">Kết Thúc Buổi Tập?</h3>
            <p className="text-[var(--color-text-muted)] mb-6">
              Còn {activeSets.filter((s) => s.status === 'PLANNED').length} hiệp
              chưa hoàn thành. Kết thúc buổi tập?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowConfirmEnd(false)}
                className="flex-1 py-3 bg-[var(--color-app-bg)] text-white rounded-xl font-semibold border border-[var(--color-border)] transition-colors hover:bg-gray-800"
              >
                Tiếp tục tập
              </button>
              <button
                onClick={doEndWorkout}
                className="flex-1 py-3 bg-red-500 hover:bg-red-600 text-white rounded-xl font-semibold transition-colors"
              >
                Kết thúc
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-4xl space-y-4 sm:space-y-8">
        {sessionExercises.map((we, index) => {
          const ex = exercises.find(
            (e) => e.id === getSessionExerciseId(activeSession, we)
          );
          if (!ex) return null;
          return (
            <div key={we.id} className="relative">
              <div className="absolute -left-6 top-6 bottom-0 w-px bg-[var(--color-border)] hidden lg:block"></div>
              <div className="absolute -left-8 top-6 w-5 h-5 rounded-full bg-[var(--color-panel-bg)] border-2 border-[var(--color-border)] z-10 hidden lg:flex items-center justify-center text-[8px] font-bold text-[var(--color-text-muted)]">
                {index + 1}
              </div>
              <ExerciseCard key={ex.id} workoutExercise={we} exercise={ex} />
            </div>
          );
        })}
      </div>
    </WorkoutPage>
  );
}
