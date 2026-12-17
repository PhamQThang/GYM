import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '../../../shared/ui/Card';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import type {
  WorkoutDay,
  WorkoutDayFields,
  WorkoutProgram
} from '../../tracker/model/types';
import {
  getActiveWorkoutProgram,
  getProgramDays,
  shouldArchiveWorkoutProgram,
  WORKOUT_WEEKDAYS
} from '../model/workout-plans';
import { toLocalDateKey } from '../../tracker/model/analytics';
import ProgramEditor from './ProgramEditor';
import StarterPlanForm from './StarterPlanForm';
import { initGlobalAudio } from '../model/notifications';
import { ROUTES } from '../../../shared/routing/navigation';

const secondaryButton =
  'rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold hover:bg-[var(--color-card-hover)] disabled:opacity-40';
const primaryButton =
  'rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-on-primary disabled:opacity-40';
const field =
  'w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-app-bg)] px-3 py-2 text-sm';

export default function TrackerProgramEditor() {
  const navigate = useNavigate();
  const programs = useTrackerStore((state) => state.programs);
  const activeProgramId = useTrackerStore((state) => state.activeProgramId);
  const workoutDays = useTrackerStore((state) => state.workoutDays);
  const workoutExercises = useTrackerStore((state) => state.workoutExercises);
  const workoutHistory = useTrackerStore((state) => state.workoutHistory);
  const activeSession = useTrackerStore((state) => state.activeSession);
  const exercises = useTrackerStore((state) => state.exercises);
  const createProgram = useTrackerStore((state) => state.createWorkoutProgram);
  const createStarterProgram = useTrackerStore(
    (state) => state.createStarterProgram
  );
  const startWorkout = useTrackerStore((state) => state.startWorkout);
  const renameProgram = useTrackerStore((state) => state.renameWorkoutProgram);
  const selectProgram = useTrackerStore((state) => state.selectWorkoutProgram);
  const removeProgram = useTrackerStore((state) => state.removeWorkoutProgram);
  const restoreProgram = useTrackerStore(
    (state) => state.restoreWorkoutProgram
  );
  const addDay = useTrackerStore((state) => state.addWorkoutDay);
  const cloneDay = useTrackerStore((state) => state.cloneWorkoutDay);
  const archiveDay = useTrackerStore((state) => state.setWorkoutDayArchived);
  const addExerciseToDay = useTrackerStore((state) => state.addExerciseToDay);
  const removeExercise = useTrackerStore(
    (state) => state.removeExerciseFromDay
  );
  const updateExercise = useTrackerStore(
    (state) => state.updateWorkoutExercise
  );
  const reorder = useTrackerStore((state) => state.reorderExercises);

  const [view, setView] = useState<{
    programId: string;
    copiedDayId?: string;
  }>();
  const [programForm, setProgramForm] = useState<{
    mode: 'create' | 'copy' | 'rename';
    name: string;
  }>();
  const [addingDay, setAddingDay] = useState(false);
  const [showStarter, setShowStarter] = useState(
    () => !programs.some((entry) => !entry.is_archived)
  );

  const activeProgram = getActiveWorkoutProgram(programs, activeProgramId);
  const program =
    programs.find((entry) => entry.id === view?.programId) ??
    activeProgram ??
    programs[0];
  const copiedDayId =
    program?.id === view?.programId ? view?.copiedDayId : undefined;
  const activeDays = getProgramDays(workoutDays, program?.id);
  const archivedDays = getProgramDays(workoutDays, program?.id, true).filter(
    (day) => day.is_active === false
  );
  const archiveOnly =
    program &&
    shouldArchiveWorkoutProgram(
      program,
      workoutDays,
      workoutHistory,
      activeSession
    );

  if (showStarter) {
    return (
      <StarterPlanForm
        onBack={program ? () => setShowStarter(false) : undefined}
        onManual={() => {
          setShowStarter(false);
          setProgramForm({ mode: 'create', name: '' });
        }}
        onUse={(plan, startNow) => {
          if (startNow && useTrackerStore.getState().activeSession)
            return false;
          const created = createStarterProgram(plan);
          if (!created) return false;
          setView({ programId: created.programId });
          setAddingDay(false);
          setProgramForm(undefined);
          setShowStarter(false);
          if (startNow) {
            initGlobalAudio();
            startWorkout(created.firstDayId);
            navigate(ROUTES.workout);
          }
          return true;
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          {program && (
            <label className="grid min-w-56 flex-1 gap-1 text-sm">
              Giáo án của bạn
              <select
                className={field}
                value={program.id}
                onChange={(event) => {
                  setView({ programId: event.target.value });
                  setProgramForm(undefined);
                  setAddingDay(false);
                }}
              >
                {programs.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                    {entry.is_archived
                      ? ' (đã lưu trữ)'
                      : entry.id === activeProgram?.id
                        ? ' (đang dùng)'
                        : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            className={primaryButton}
            onClick={() => setProgramForm({ mode: 'create', name: '' })}
          >
            Tạo giáo án
          </button>
          <button
            type="button"
            className={secondaryButton}
            onClick={() => setShowStarter(true)}
          >
            Gợi ý giáo án
          </button>
          {program && (
            <button
              type="button"
              className={secondaryButton}
              onClick={() =>
                setProgramForm({
                  mode: 'copy',
                  name: program.name + ' (bản sao)'
                })
              }
            >
              {program.is_system ? 'Sao chép giáo án mẫu' : 'Sao chép giáo án'}
            </button>
          )}
        </div>

        {program && (
          <div className="flex flex-wrap gap-2">
            {program.is_archived ? (
              <button
                type="button"
                className={secondaryButton}
                onClick={() => restoreProgram(program.id)}
              >
                Khôi phục giáo án
              </button>
            ) : (
              <>
                {program.id !== activeProgram?.id && (
                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() => selectProgram(program.id)}
                  >
                    Dùng giáo án này
                  </button>
                )}
                <button
                  type="button"
                  className={secondaryButton}
                  onClick={() =>
                    setProgramForm({ mode: 'rename', name: program.name })
                  }
                >
                  Đổi tên
                </button>
                <button
                  type="button"
                  className={secondaryButton}
                  onClick={() => {
                    if (
                      archiveOnly ||
                      window.confirm('Xóa giáo án nháp này?')
                    ) {
                      removeProgram(program.id);
                      setProgramForm(undefined);
                      setAddingDay(false);
                    }
                  }}
                >
                  {archiveOnly ? 'Lưu trữ giáo án' : 'Xóa giáo án nháp'}
                </button>
              </>
            )}
          </div>
        )}

        {programForm && (
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (programForm.mode === 'rename' && program) {
                renameProgram(program.id, programForm.name);
              } else {
                const id = createProgram(
                  programForm.name,
                  programForm.mode === 'copy' ? program?.id : undefined
                );
                if (id) setView({ programId: id });
                setAddingDay(false);
              }
              setProgramForm(undefined);
            }}
          >
            <label className="grid min-w-48 flex-1 gap-1 text-sm">
              Tên giáo án
              <input
                className={field}
                required
                autoFocus
                value={programForm.name}
                onChange={(event) =>
                  setProgramForm({ ...programForm, name: event.target.value })
                }
              />
            </label>
            <button
              className={primaryButton}
              disabled={!programForm.name.trim()}
            >
              {programForm.mode === 'copy' ? 'Lưu bản sao' : 'Lưu giáo án'}
            </button>
            <button
              type="button"
              className={secondaryButton}
              onClick={() => setProgramForm(undefined)}
            >
              Hủy
            </button>
          </form>
        )}
      </Card>

      {program && !program.is_archived && (
        <ScheduleControls
          key={`schedule:${program.id}`}
          program={program}
          days={activeDays}
        />
      )}

      {program && !program.is_archived && addingDay && (
        <Card className="space-y-3">
          <h3 className="font-semibold">Ngày tập mới</h3>
          <DayFieldsForm
            onSave={(fields) => {
              addDay(program.id, fields);
              setAddingDay(false);
            }}
            onCancel={() => setAddingDay(false)}
          />
        </Card>
      )}

      {program && (
        <ProgramEditor
          key={`editor:${program.id}:${Boolean(program.is_archived)}:${copiedDayId ?? ''}`}
          program={program}
          workoutDays={activeDays}
          workoutExercises={workoutExercises}
          exercises={exercises}
          initialExpandedDayId={copiedDayId}
          actions={
            program.is_archived
              ? undefined
              : {
                  addDay: () => setAddingDay(true),
                  addExercise: (dayId, exerciseId) =>
                    addExerciseToDay(dayId, { exercise_id: exerciseId }),
                  removeExercise,
                  updateExercise,
                  reorder
                }
          }
          renderDayControls={
            program.is_archived
              ? undefined
              : (dayId) => {
                  const index = activeDays.findIndex((day) => day.id === dayId);
                  const day = activeDays[index];
                  return (
                    day && (
                      <DayControls
                        day={day}
                        programs={programs}
                        first={index === 0}
                        last={index === activeDays.length - 1}
                        onCopy={(programId, fields) => {
                          const id = cloneDay(day.id, { programId, fields });
                          if (id) {
                            setView({ programId, copiedDayId: id });
                            setAddingDay(false);
                            setProgramForm(undefined);
                          }
                        }}
                      />
                    )
                  );
                }
          }
        />
      )}

      {program && !program.is_archived && archivedDays.length > 0 && (
        <Card className="space-y-2">
          <h3 className="font-semibold">Ngày đã lưu trữ</h3>
          {archivedDays.map((day) => (
            <div
              key={day.id}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span>{day.name}</span>
              <button
                type="button"
                className={secondaryButton}
                onClick={() => archiveDay(day.id, false)}
              >
                Khôi phục {day.name}
              </button>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

function ScheduleControls({
  program,
  days
}: {
  program: WorkoutProgram;
  days: WorkoutDay[];
}) {
  const setMode = useTrackerStore((state) => state.setWorkoutScheduleMode);
  const reschedule = useTrackerStore((state) => state.rescheduleWorkoutDay);
  const cancel = useTrackerStore((state) => state.cancelWorkoutReschedule);
  const overrides = useTrackerStore((state) => state.workoutScheduleOverrides);
  const [dayId, setDayId] = useState<string>();
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [error, setError] = useState('');
  const selectedDay = days.find((day) => day.id === dayId) ?? days[0];
  const today = toLocalDateKey(new Date());
  const upcoming = overrides
    .filter(
      (entry) =>
        entry.to_date >= today &&
        days.some((day) => day.id === entry.workout_day_id)
    )
    .sort((a, b) => a.to_date.localeCompare(b.to_date));

  return (
    <Card className="space-y-3">
      <label className="grid max-w-60 gap-1 text-sm">
        Cách xếp lịch
        <select
          className={field}
          value={program.schedule_mode ?? 'weekly'}
          onChange={(event) =>
            setMode(
              program.id,
              event.target.value === 'rotation' ? 'rotation' : 'weekly'
            )
          }
        >
          <option value="weekly">Theo tuần</option>
          <option value="rotation">Xoay vòng</option>
        </select>
      </label>
      {program.schedule_mode === 'rotation' ? (
        <p className="text-sm text-[var(--color-text-muted)]">
          Buổi kế tiếp đi theo thứ tự các ngày bên dưới.
        </p>
      ) : (
        selectedDay && (
          <details className="space-y-3">
            <summary className="cursor-pointer text-sm font-semibold">
              Dời một buổi tập
            </summary>
            <form
              className="grid gap-2 sm:grid-cols-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (
                  !reschedule({
                    workout_day_id: selectedDay.id,
                    from_date: fromDate,
                    to_date: toDate
                  })
                ) {
                  setError(
                    'Buổi đã ghi hoặc đang tập được giữ nguyên. Chọn một buổi chưa ghi theo lịch và ngày mới hợp lệ.'
                  );
                  return;
                }
                setFromDate('');
                setToDate('');
                setError('');
              }}
            >
              <label className="grid gap-1 text-sm">
                Buổi cần dời
                <select
                  className={field}
                  value={selectedDay.id}
                  onChange={(event) => setDayId(event.target.value)}
                >
                  {days.map((day) => (
                    <option key={day.id} value={day.id}>
                      {day.name} · {WORKOUT_WEEKDAYS[day.day_of_week]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-sm">
                Ngày gốc
                <input
                  className={field}
                  type="date"
                  required
                  value={fromDate}
                  onChange={(event) => setFromDate(event.target.value)}
                />
              </label>
              <label className="grid gap-1 text-sm">
                Ngày tập mới
                <input
                  className={field}
                  type="date"
                  required
                  min={today}
                  value={toDate}
                  onChange={(event) => setToDate(event.target.value)}
                />
              </label>
              <div className="sm:col-span-3">
                <button className={primaryButton}>Lưu lịch dời</button>
                {error && (
                  <p role="alert" className="mt-2 text-sm text-red-400">
                    {error}
                  </p>
                )}
              </div>
            </form>
            {upcoming.map((entry) => (
              <div
                key={entry.workout_day_id + entry.from_date}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <span>
                  {days.find((day) => day.id === entry.workout_day_id)?.name} ·{' '}
                  {entry.from_date} → {entry.to_date}
                </span>
                <button
                  type="button"
                  className={secondaryButton}
                  onClick={() =>
                    setError(
                      cancel(entry.workout_day_id, entry.from_date)
                        ? ''
                        : 'Buổi đã ghi hoặc đang tập được giữ nguyên.'
                    )
                  }
                >
                  Hủy dời
                </button>
              </div>
            ))}
          </details>
        )
      )}
    </Card>
  );
}

function DayControls({
  day,
  programs,
  first,
  last,
  onCopy
}: {
  day: WorkoutDay;
  programs: WorkoutProgram[];
  first: boolean;
  last: boolean;
  onCopy: (programId: string, fields: WorkoutDayFields) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [copyTarget, setCopyTarget] = useState<string>();
  const editDay = useTrackerStore((state) => state.updateWorkoutDay);
  const moveDay = useTrackerStore((state) => state.moveWorkoutDay);
  const archiveDay = useTrackerStore((state) => state.setWorkoutDayArchived);

  if (editing) {
    return (
      <DayFieldsForm
        initial={day}
        onSave={(fields) => {
          editDay(day.id, fields);
          setEditing(false);
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }
  if (copyTarget !== undefined) {
    const destinations = programs.filter((program) => !program.is_archived);
    const destination = destinations.find(
      (program) => program.id === copyTarget
    );
    return (
      <DayFieldsForm
        initial={{ ...day, name: day.name + ' (bản sao)' }}
        submitLabel="Lưu bản sao ngày"
        onSave={(fields) => {
          if (destination) onCopy(destination.id, fields);
        }}
        onCancel={() => setCopyTarget(undefined)}
        disabled={!destination}
      >
        <label className="grid min-w-0 gap-1 text-sm sm:col-span-2">
          Giáo án đích
          <select
            className={field}
            value={destination?.id ?? ''}
            onChange={(event) => setCopyTarget(event.target.value)}
          >
            {!destination && (
              <option value="" disabled>
                Chọn giáo án đích
              </option>
            )}
            {destinations.map((program) => (
              <option key={program.id} value={program.id}>
                {program.name}
              </option>
            ))}
          </select>
        </label>
      </DayFieldsForm>
    );
  }
  return (
    <div className="space-y-2 text-sm">
      <p className="text-[var(--color-text-muted)]">
        {WORKOUT_WEEKDAYS[day.day_of_week]}
      </p>
      {day.notes && <p className="whitespace-pre-wrap">{day.notes}</p>}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={secondaryButton}
          onClick={() => setEditing(true)}
        >
          Sửa ngày
        </button>
        <button
          type="button"
          className={secondaryButton}
          onClick={() => setCopyTarget(day.program_id)}
        >
          Sao chép ngày
        </button>
        <button
          type="button"
          className={secondaryButton}
          disabled={first}
          onClick={() => moveDay(day.id, -1)}
        >
          Đưa lên
        </button>
        <button
          type="button"
          className={secondaryButton}
          disabled={last}
          onClick={() => moveDay(day.id, 1)}
        >
          Đưa xuống
        </button>
        <button
          type="button"
          className={secondaryButton}
          onClick={() => archiveDay(day.id, true)}
        >
          Lưu trữ ngày
        </button>
      </div>
    </div>
  );
}

function DayFieldsForm({
  initial,
  onSave,
  onCancel,
  children,
  submitLabel = 'Lưu ngày tập',
  disabled = false
}: {
  initial?: WorkoutDayFields;
  onSave: (fields: WorkoutDayFields) => void;
  onCancel: () => void;
  children?: ReactNode;
  submitLabel?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<WorkoutDayFields>(() => ({
    name: initial?.name ?? '',
    day_of_week: initial?.day_of_week ?? 1,
    focus: initial?.focus ?? '',
    notes: initial?.notes ?? ''
  }));
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!disabled && draft.name.trim()) onSave(draft);
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {children}
        <label className="grid gap-1 text-sm">
          Tên ngày tập
          <input
            className={field}
            autoFocus
            required
            value={draft.name}
            onChange={(event) =>
              setDraft({ ...draft, name: event.target.value })
            }
          />
        </label>
        <label className="grid gap-1 text-sm">
          Thứ trong tuần
          <select
            className={field}
            value={draft.day_of_week}
            onChange={(event) =>
              setDraft({ ...draft, day_of_week: Number(event.target.value) })
            }
          >
            {WORKOUT_WEEKDAYS.map((label, index) => (
              <option key={label} value={index}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Trọng tâm
          <input
            className={field}
            value={draft.focus}
            onChange={(event) =>
              setDraft({ ...draft, focus: event.target.value })
            }
          />
        </label>
        <label className="grid gap-1 text-sm">
          Ghi chú
          <textarea
            className={field}
            rows={2}
            value={draft.notes}
            onChange={(event) =>
              setDraft({ ...draft, notes: event.target.value })
            }
          />
        </label>
      </div>
      <div className="flex gap-2">
        <button
          className={primaryButton}
          disabled={disabled || !draft.name.trim()}
        >
          {submitLabel}
        </button>
        <button type="button" className={secondaryButton} onClick={onCancel}>
          Hủy
        </button>
      </div>
    </form>
  );
}
