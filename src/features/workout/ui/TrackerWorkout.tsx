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
import { getOrderedWorkoutExercises } from '../model/workout-order';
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

  const summaryId = searchParams.get('summary');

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

  const [confirmSessionId, setConfirmSessionId] = useState<string>();

  if (summaryId !== null) {
    const recordedSession = workoutHistory.find(
      (session) => session.id === summaryId && session.status === 'COMPLETED'
    );
    // The old summary=1 URL did not identify a recorded session.
    return recordedSession ? (
      <WorkoutSummary session={recordedSession} syncStatus={syncStatus} />
    ) : (
      <Navigate replace to={ROUTES.workout} />
    );
  }
  if (activeSession?.status === 'REVIEWING' && pathname !== ROUTES.workout) {
    return <Navigate replace to={ROUTES.workout} />;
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

  const isReviewing = activeSession.status === 'REVIEWING';
  const remainingSets = activeSets.filter((s) => s.status === 'PLANNED').length;
  const hasCompletedSets = activeSets.some((s) => s.status === 'COMPLETED');

  const doEndWorkout = () => {
    const sessionId = endWorkout();
    setConfirmSessionId(undefined);
    if (sessionId) setSearchParams({ summary: sessionId });
  };

  const handleFinishRequest = () => {
    if (remainingSets > 0 || !hasCompletedSets) {
      setConfirmSessionId(activeSession.id);
    } else {
      doEndWorkout();
    }
  };

  // Find the active day config
  const activeDay = workoutDays.find(
    (d) => d.id === activeSession.workout_day_id
  );
  const sessionExercises = getOrderedWorkoutExercises(
    workoutExercises.filter(
      (we) => we.workout_day_id === activeDay?.id && we.is_active !== false
    ),
    activeSession.loaded_planned_exercises,
    activeSets
  );

  return (
    <WorkoutPage>
      {isReviewing ? (
        <section className="intro-surface rounded-2xl border border-[var(--color-border)] p-5 sm:p-8">
          <h2 className="text-xl font-bold">
            {activeSession.workout_day_name ?? activeDay?.name ?? 'Buổi tập'}
          </h2>
          <p className="mt-2 text-text-muted">Buổi tập đang chờ kết thúc.</p>
          <button
            type="button"
            onClick={handleFinishRequest}
            className="mt-4 min-h-11 rounded-xl bg-primary px-5 py-2 font-semibold text-on-primary"
          >
            Kết thúc tập
          </button>
        </section>
      ) : (
        <ActiveWorkoutHeader
          workoutDay={activeDay}
          workoutName={activeSession.workout_day_name}
          programPhase={
            programs.find((program) => program.id === activeDay?.program_id)
              ?.phase
          }
          onFinish={handleFinishRequest}
        />
      )}

      {confirmSessionId === activeSession.id && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="finish-workout-title"
            aria-describedby="finish-workout-description"
            className="bg-[var(--color-panel-bg)] border border-[var(--color-border)] rounded-2xl w-full max-w-sm p-6 shadow-2xl"
          >
            <h3 id="finish-workout-title" className="text-xl font-bold mb-4">
              Kết thúc buổi tập?
            </h3>
            <p
              id="finish-workout-description"
              className="text-[var(--color-text-muted)] mb-6"
            >
              {hasCompletedSets
                ? `Còn ${remainingSets} hiệp chưa hoàn thành. Kết thúc sẽ ghi các hiệp đã hoàn thành vào lịch sử.`
                : 'Chưa có hiệp nào hoàn thành. Kết thúc sẽ đóng bản nháp.'}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmSessionId(undefined)}
                className="flex-1 py-3 bg-app-bg text-text-main rounded-xl font-semibold border border-[var(--color-border)] transition-colors hover:bg-card-hover"
              >
                {isReviewing ? 'Quay lại' : 'Tiếp tục tập'}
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

      {!isReviewing && (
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
      )}
    </WorkoutPage>
  );
}
