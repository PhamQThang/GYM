import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Plus,
  Settings2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Check,
  FolderPlus,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import { Card } from '../../../shared/ui/Card';
import ExercisePicker from './ExercisePicker';
import {
  isValidProgressionIncrement,
  isValidWorkoutPlan
} from '../model/workout-validation';
import type {
  Exercise,
  WorkoutDay,
  WorkoutExercise,
  WorkoutProgram
} from '../../tracker/model/types';

type DayExercise = Pick<
  WorkoutExercise,
  | 'id'
  | 'workout_day_id'
  | 'exercise_id'
  | 'fallback_exercise_id'
  | 'order_index'
  | 'planned_sets'
  | 'rep_range_min'
  | 'rep_range_max'
  | 'rest_seconds'
  | 'is_active'
  | 'progression_increment_kg'
>;
type ExerciseEntry = Pick<
  Exercise,
  'id' | 'name' | 'primary_muscle' | 'equipment' | 'is_active' | 'is_custom'
>;
type ProgramActions = {
  addDay: () => void;
  addExercise: (dayId: string, exerciseId: string) => void;
  removeExercise: (id: string) => void;
  updateExercise: (id: string, values: Partial<WorkoutExercise>) => void;
  reorder: (dayId: string, ids: string[]) => void;
};

export default function ProgramEditor({
  program,
  workoutDays,
  workoutExercises,
  exercises,
  actions,
  renderDayControls,
  renderExercise,
  initialExpandedDayId
}: {
  program?: Pick<WorkoutProgram, 'id' | 'name' | 'phase'>;
  workoutDays: Pick<
    WorkoutDay,
    'id' | 'program_id' | 'name' | 'focus' | 'is_active'
  >[];
  workoutExercises: DayExercise[];
  exercises: ExerciseEntry[];
  actions?: ProgramActions;
  renderDayControls?: (dayId: string) => ReactNode;
  renderExercise?: (dayIndex: number, slotIndex: number) => ReactNode;
  initialExpandedDayId?: string;
}) {
  const pDays = workoutDays.filter(
    (d) => d.program_id === program?.id && d.is_active !== false
  );

  const [expandedDay, setExpandedDay] = useState<string | null>(
    initialExpandedDayId ?? pDays[0]?.id ?? null
  );
  const copiedDayButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    copiedDayButton.current?.focus();
  }, [initialExpandedDayId]);
  const [editingExId, setEditingExId] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    planned_sets: '',
    rep_range_min: '',
    rep_range_max: '',
    rest_seconds: '',
    progression_increment_kg: ''
  });
  const [fallbackId, setFallbackId] = useState<string>();
  const [editError, setEditError] = useState('');
  const [picker, setPicker] = useState<
    { dayId: string } | { originalId: string } | null
  >(null);
  const beginEdit = (exercise: DayExercise) => {
    setEditingExId(exercise.id);
    setDraft({
      planned_sets: String(exercise.planned_sets),
      rep_range_min: String(exercise.rep_range_min),
      rep_range_max: String(exercise.rep_range_max),
      rest_seconds: String(exercise.rest_seconds),
      progression_increment_kg:
        exercise.progression_increment_kg?.toString() ?? ''
    });
    setFallbackId(exercise.fallback_exercise_id);
    setEditError('');
  };
  const saveEdit = (exerciseId: string) => {
    const { progression_increment_kg, ...required } = draft;
    const values = {
      planned_sets: Number(draft.planned_sets),
      rep_range_min: Number(draft.rep_range_min),
      rep_range_max: Number(draft.rep_range_max),
      rest_seconds: Number(draft.rest_seconds)
    };
    if (
      Object.values(required).some((value) => value.trim() === '') ||
      !isValidWorkoutPlan(values)
    ) {
      setEditError(
        'Số hiệp phải là số nguyên dương; reps là số nguyên không âm, nhỏ nhất không vượt lớn nhất; thời gian nghỉ không âm.'
      );
      return;
    }
    const rawIncrement = progression_increment_kg.trim();
    const increment = rawIncrement
      ? Number(rawIncrement.replace(',', '.'))
      : undefined;
    if (
      rawIncrement &&
      (!/^\d+(?:[.,]\d{1,2})?$/.test(rawIncrement) ||
        !isValidProgressionIncrement(increment))
    ) {
      setEditError(
        'Bước tăng tạ phải lớn hơn 0 và có tối đa hai chữ số thập phân.'
      );
      return;
    }
    actions?.updateExercise(exerciseId, {
      ...values,
      progression_increment_kg: increment,
      fallback_exercise_id: fallbackId
    });
    setEditingExId(null);
    setEditError('');
  };

  if (!program)
    return (
      <Card className="text-[var(--color-text-muted)]">
        Chưa có giáo án đang hoạt động.
      </Card>
    );

  return (
    <div
      className={`animate-in fade-in duration-300 ${renderExercise ? 'space-y-5' : 'space-y-6 pb-20'}`}
    >
      <div className="flex justify-between items-center bg-[var(--color-panel-bg)] border border-[var(--color-border)] p-6 rounded-2xl">
        <div>
          <h2 className="text-2xl font-bold text-text-main">{program.name}</h2>
          <p className="text-sm text-[var(--color-text-muted)] mt-1">
            {program.phase}
          </p>
        </div>
        {actions && (
          <button
            onClick={actions.addDay}
            className="flex items-center gap-2 bg-[var(--color-app-bg)] border border-[var(--color-border)] hover:bg-[var(--color-card-hover)] px-4 py-2 rounded-xl transition-colors text-sm font-semibold"
          >
            <FolderPlus className="w-4 h-4 text-[var(--color-primary)]" />
            Thêm Ngày
          </button>
        )}
      </div>

      <div className="space-y-4">
        {pDays.map((day, idx) => {
          const dayExercises = workoutExercises
            .filter(
              (we) => we.workout_day_id === day.id && we.is_active !== false
            )
            .sort((a, b) => a.order_index - b.order_index);

          const isExpanded = expandedDay === day.id;

          return (
            <Card
              key={day.id}
              className="overflow-hidden p-0 border-[var(--color-border)]"
            >
              <button
                type="button"
                ref={
                  day.id === initialExpandedDayId ? copiedDayButton : undefined
                }
                aria-expanded={isExpanded}
                onClick={() => setExpandedDay(isExpanded ? null : day.id)}
                className="w-full flex items-center justify-between p-4 sm:p-6 bg-[var(--color-card-bg)] hover:bg-[var(--color-card-hover)] outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] focus-visible:-outline-offset-2 transition-colors"
              >
                <div className="flex items-center gap-4">
                  <span className="w-8 h-8 shrink-0 rounded-lg bg-[var(--color-app-bg)] border border-[var(--color-border)] flex items-center justify-center font-bold text-sm text-[var(--color-text-muted)]">
                    {(idx + 1).toString().padStart(2, '0')}
                  </span>
                  <div className="text-left">
                    <h3 className="font-bold text-lg">{day.name}</h3>
                    <div className="text-xs text-[var(--color-text-muted)] flex flex-wrap items-center gap-2">
                      <span>
                        Tiêu điểm:{' '}
                        <span className="text-[var(--color-primary)]">
                          {day.focus}
                        </span>
                      </span>
                      <span className="whitespace-nowrap">
                        • {dayExercises.length} bài tập
                      </span>
                    </div>
                  </div>
                </div>
                {isExpanded ? (
                  <ChevronUp className="w-5 h-5 text-[var(--color-text-muted)]" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-[var(--color-text-muted)]" />
                )}
              </button>

              {isExpanded && (
                <div className="p-3 sm:p-6 border-t border-[var(--color-border)] bg-[var(--color-panel-bg)] space-y-3">
                  {renderDayControls?.(day.id)}
                  {dayExercises.map((we, index) => {
                    if (renderExercise) {
                      return (
                        <Fragment key={we.id}>
                          {renderExercise(idx, index)}
                        </Fragment>
                      );
                    }
                    const ex = exercises.find((e) => e.id === we.exercise_id);
                    if (!ex) return null;

                    const moveUp = () => {
                      if (index === 0) return;
                      const arr = [...dayExercises];
                      const t1 = arr[index - 1];
                      const t2 = arr[index];
                      if (!t1 || !t2) return;
                      [arr[index - 1], arr[index]] = [t2, t1];
                      actions?.reorder(
                        day.id,
                        arr.map((a) => a.id)
                      );
                    };

                    const moveDown = () => {
                      if (index === dayExercises.length - 1) return;
                      const arr = [...dayExercises];
                      const t1 = arr[index + 1];
                      const t2 = arr[index];
                      if (!t1 || !t2) return;
                      [arr[index + 1], arr[index]] = [t2, t1];
                      actions?.reorder(
                        day.id,
                        arr.map((a) => a.id)
                      );
                    };

                    const isEditing = editingExId === we.id;
                    const fallback = exercises.find(
                      (entry) =>
                        entry.id ===
                        (isEditing ? fallbackId : we.fallback_exercise_id)
                    );

                    return (
                      <div
                        key={we.id}
                        className={`flex items-start gap-4 p-4 rounded-xl border transition-colors ${isEditing ? 'bg-[var(--color-card-bg)] border-[var(--color-primary)]/50 ring-1 ring-[var(--color-primary)]/20' : 'bg-[var(--color-app-bg)] border-[var(--color-border)] hover:border-[var(--color-card-hover)]'}`}
                      >
                        {actions && !isEditing && (
                          <div className="flex flex-col gap-1 mt-1 shrink-0">
                            <button
                              aria-label={`Đưa ${ex.name} lên`}
                              onClick={moveUp}
                              disabled={index === 0}
                              className="p-1 text-[var(--color-text-muted)] hover:text-text-main disabled:opacity-30 disabled:hover:text-[var(--color-text-muted)] rounded"
                            >
                              <ArrowUp
                                aria-hidden="true"
                                className="w-3.5 h-3.5"
                              />
                            </button>
                            <button
                              aria-label={`Đưa ${ex.name} xuống`}
                              onClick={moveDown}
                              disabled={index === dayExercises.length - 1}
                              className="p-1 text-[var(--color-text-muted)] hover:text-text-main disabled:opacity-30 disabled:hover:text-[var(--color-text-muted)] rounded"
                            >
                              <ArrowDown
                                aria-hidden="true"
                                className="w-3.5 h-3.5"
                              />
                            </button>
                          </div>
                        )}

                        <div className="flex-1 min-w-0">
                          {!isEditing ? (
                            <>
                              <h4 className="font-bold text-sm flex items-center gap-2 flex-wrap">
                                <span className="min-w-0 break-words">
                                  {ex.name}
                                </span>
                                {ex.is_custom && (
                                  <span className="text-[8px] bg-[var(--color-primary)]/10 text-[var(--color-primary)] px-1.5 py-0.5 rounded uppercase tracking-widest border border-[var(--color-primary)]/20 shrink-0">
                                    Tùy Chỉnh
                                  </span>
                                )}
                              </h4>
                              <div className="flex flex-wrap items-center gap-3 mt-2 text-xs uppercase tracking-wider font-semibold">
                                <span className="text-[var(--color-primary)]">
                                  {we.planned_sets} Hiệp
                                </span>
                                <span className="text-blue-400">
                                  {we.rep_range_min}-{we.rep_range_max} Reps
                                </span>
                                <span className="text-orange-400">
                                  {we.rest_seconds}s Nghỉ
                                </span>
                                {we.progression_increment_kg !== undefined && (
                                  <span>
                                    Bước tăng{' '}
                                    {we.progression_increment_kg.toLocaleString(
                                      'vi-VN'
                                    )}{' '}
                                    kg
                                  </span>
                                )}
                              </div>
                              {fallback && (
                                <p className="mt-2 break-words text-xs text-[var(--color-text-muted)]">
                                  Bài thay thế khi máy bận · {fallback.name}
                                  {fallback.is_active === false && ' (đã ẩn)'}
                                </p>
                              )}
                            </>
                          ) : (
                            <div className="space-y-4">
                              <h4 className="font-bold text-sm flex items-center gap-2 flex-wrap">
                                <span className="min-w-0 break-words">
                                  {ex.name} (Chỉnh Sửa)
                                </span>
                                {ex.is_custom && (
                                  <span className="text-[8px] bg-[var(--color-primary)]/10 text-[var(--color-primary)] px-1.5 py-0.5 rounded uppercase tracking-widest border border-[var(--color-primary)]/20 shrink-0">
                                    Tùy Chỉnh
                                  </span>
                                )}
                              </h4>
                              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                <div>
                                  <label className="block text-xs text-[var(--color-text-muted)] uppercase mb-1">
                                    Số Hiệp
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={draft.planned_sets}
                                    onChange={(e) =>
                                      setDraft({
                                        ...draft,
                                        planned_sets: e.target.value
                                      })
                                    }
                                    className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-3 py-1.5 rounded-lg text-sm"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-[var(--color-text-muted)] uppercase mb-1">
                                    Reps Nhỏ Nhất
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={draft.rep_range_min}
                                    onChange={(e) =>
                                      setDraft({
                                        ...draft,
                                        rep_range_min: e.target.value
                                      })
                                    }
                                    className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-3 py-1.5 rounded-lg text-sm"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-[var(--color-text-muted)] uppercase mb-1">
                                    Reps Lớn Nhất
                                  </label>
                                  <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={draft.rep_range_max}
                                    onChange={(e) =>
                                      setDraft({
                                        ...draft,
                                        rep_range_max: e.target.value
                                      })
                                    }
                                    className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-3 py-1.5 rounded-lg text-sm"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs text-[var(--color-text-muted)] uppercase mb-1">
                                    Nghỉ (Giây)
                                  </label>
                                  <select
                                    value={draft.rest_seconds}
                                    onChange={(e) =>
                                      setDraft({
                                        ...draft,
                                        rest_seconds: e.target.value
                                      })
                                    }
                                    className="w-full bg-[var(--color-panel-bg)] border border-[var(--color-border)] px-3 py-1.5 rounded-lg text-sm"
                                  >
                                    {[
                                      ...new Set([
                                        0,
                                        45,
                                        60,
                                        90,
                                        120,
                                        180,
                                        we.rest_seconds
                                      ])
                                    ]
                                      .sort((a, b) => a - b)
                                      .map((seconds) => (
                                        <option key={seconds} value={seconds}>
                                          {seconds}s
                                        </option>
                                      ))}
                                  </select>
                                </div>
                              </div>
                              <label className="block max-w-52 space-y-1">
                                <span className="block text-xs text-[var(--color-text-muted)]">
                                  Bước tăng tạ (kg)
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={draft.progression_increment_kg}
                                  onChange={(e) =>
                                    setDraft({
                                      ...draft,
                                      progression_increment_kg: e.target.value
                                    })
                                  }
                                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-panel-bg)] px-3 py-1.5 text-sm"
                                />
                                <span className="block text-xs text-[var(--color-text-muted)]">
                                  Để trống để tắt gợi ý.
                                </span>
                              </label>
                              <div className="space-y-2 border-t border-[var(--color-border)] pt-3">
                                <p className="text-sm font-semibold">
                                  Bài thay thế khi máy bận
                                </p>
                                {fallback && (
                                  <p className="break-words text-sm text-[var(--color-text-muted)]">
                                    {fallback.name}
                                    {fallback.is_active === false && ' (đã ẩn)'}
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPicker({ originalId: ex.id })
                                    }
                                    className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold hover:bg-[var(--color-card-hover)]"
                                  >
                                    {fallback
                                      ? 'Đổi bài thay thế'
                                      : 'Chọn bài thay thế'}
                                  </button>
                                  {fallbackId !== undefined && (
                                    <button
                                      type="button"
                                      onClick={() => setFallbackId(undefined)}
                                      className="rounded-lg px-3 py-2 text-sm text-[var(--color-text-muted)] hover:text-text-main"
                                    >
                                      Bỏ bài thay thế
                                    </button>
                                  )}
                                </div>
                              </div>
                              {editError && (
                                <p
                                  role="alert"
                                  className="text-sm text-red-400"
                                >
                                  {editError}
                                </p>
                              )}
                              <div className="flex flex-wrap justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingExId(null)}
                                  className="rounded-lg px-3 py-2 text-sm font-semibold text-[var(--color-text-muted)] hover:text-text-main"
                                >
                                  Hủy
                                </button>
                                <button
                                  type="button"
                                  onClick={() => saveEdit(we.id)}
                                  className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-on-primary"
                                >
                                  <Check
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                  Lưu bài tập
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {actions && !isEditing && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              aria-label="Chỉnh sửa bài tập"
                              onClick={() => beginEdit(we)}
                              className="w-8 h-8 flex items-center justify-center rounded-lg border border-[var(--color-border)] hover:bg-[var(--color-card-bg)] text-[var(--color-text-muted)] hover:text-text-main"
                            >
                              <Settings2 className="w-4 h-4" />
                            </button>

                            <button
                              aria-label={`Xóa ${ex.name} khỏi ngày tập`}
                              onClick={() => {
                                if (
                                  confirm(
                                    'Bạn có chắc muốn xóa bài tập này khỏi lịch? Dữ liệu lịch sử sẽ không bị ảnh hưởng.'
                                  )
                                ) {
                                  actions.removeExercise(we.id);
                                }
                              }}
                              className="w-8 h-8 flex items-center justify-center rounded-lg border border-[var(--color-border)] hover:bg-red-500/20 text-[var(--color-text-muted)] hover:text-red-400"
                            >
                              <Trash2 aria-hidden="true" className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {dayExercises.length === 0 && (
                    <div className="text-center py-6 text-sm text-[var(--color-text-muted)]">
                      Ngày này chưa có bài tập nào.
                    </div>
                  )}

                  {actions && (
                    <button
                      onClick={() => setPicker({ dayId: day.id })}
                      className="w-full flex items-center justify-center gap-2 py-4 border-2 border-dashed border-[var(--color-border)] hover:border-[var(--color-primary)]/50 rounded-xl text-sm font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-primary)] transition-colors mt-4"
                    >
                      <Plus className="w-4 h-4" />
                      Thêm Bài Tập
                    </button>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {picker &&
        actions &&
        ('dayId' in picker ? (
          <ExercisePicker
            title="Thêm bài từ thư viện"
            exercises={exercises}
            onSelect={(id) => actions.addExercise(picker.dayId, id)}
            onClose={() => setPicker(null)}
          />
        ) : (
          <ExercisePicker
            title="Chọn bài thay thế"
            exercises={exercises.filter(
              (entry) => entry.id !== picker.originalId
            )}
            onSelect={setFallbackId}
            onClose={() => setPicker(null)}
          />
        ))}
    </div>
  );
}
