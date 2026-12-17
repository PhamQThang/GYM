import { useState } from 'react';
import { Pencil, Sparkles } from 'lucide-react';
import StarterSwapPanel from './StarterSwapPanel';
import { Select } from '../../../shared/ui/Select';
import type { Exercise } from '../../tracker/model/types';
import {
  getStarterChoices,
  MAX_STARTER_REPS,
  MAX_STARTER_SETS,
  type StarterPlan,
  type StarterSlot,
  type getStarterPlanIssue
} from '../model/starter-plan';
import ProgramEditor from './ProgramEditor';

const fields = [
  { key: 'planned_sets', label: 'Số hiệp', max: MAX_STARTER_SETS },
  { key: 'rep_range_min', label: 'Ít nhất', max: MAX_STARTER_REPS },
  { key: 'rep_range_max', label: 'Nhiều nhất', max: MAX_STARTER_REPS }
] as const;

export default function StarterPlanEditor({
  plan,
  catalog,
  issue,
  onChange
}: {
  plan: StarterPlan;
  catalog: Exercise[];
  issue: ReturnType<typeof getStarterPlanIssue>;
  onChange: (plan: StarterPlan) => void;
}) {
  // Any draft or catalog replacement unmounts the old request and its preview.
  const [selection, setSelection] = useState<{
    plan: StarterPlan;
    catalog: Exercise[];
    day: number;
    slot: number;
  }>();
  // Stable view keys keep the same editor open across swaps. Persisted IDs are assigned only on save.
  const days = plan.days.map((day, index) => ({
    ...day,
    id: `draft-${index}`,
    program_id: 'draft',
    is_active: true
  }));
  const slots = days.flatMap((day) =>
    day.exercises.map((slot, index) => ({
      ...slot,
      id: `${day.id}-${index}`,
      workout_day_id: day.id,
      order_index: index
    }))
  );
  function update(
    dayIndex: number,
    slotIndex: number,
    patch: Partial<StarterSlot>
  ) {
    onChange({
      ...plan,
      days: plan.days.map((day, i) =>
        i !== dayIndex
          ? day
          : {
              ...day,
              exercises: day.exercises.map((slot, j) =>
                j === slotIndex ? { ...slot, ...patch } : slot
              )
            }
      )
    });
  }

  return (
    <ProgramEditor
      program={{
        id: 'draft',
        name: plan.name,
        phase:
          'Tập xoay vòng theo thứ tự các buổi. Chạm vào bài để đổi hoặc chỉnh số hiệp và số lần. Rời trang khi chưa lưu sẽ mất bản nháp.'
      }}
      workoutDays={days}
      workoutExercises={slots}
      exercises={catalog}
      renderExercise={(dayIndex, slotIndex) => {
        const day = plan.days[dayIndex]!;
        const slot = day.exercises[slotIndex]!;
        const exercise = catalog.find((item) => item.id === slot.exercise_id);
        const choices = getStarterChoices(
          plan.preferences.equipment,
          slot.movement,
          catalog,
          day.exercises
            .filter((_, index) => index !== slotIndex)
            .map((item) => item.exercise_id)
        );
        const unavailable = !choices.some(
          (item) => item.id === slot.exercise_id
        );
        const selected =
          selection?.plan === plan &&
          selection.catalog === catalog &&
          selection.day === dayIndex &&
          selection.slot === slotIndex;
        const invalid =
          issue?.dayIndex === dayIndex && issue.slotIndex === slotIndex;
        return (
          <details
            onToggle={(event) => {
              if (!event.currentTarget.open && selected)
                setSelection(undefined);
            }}
            className={`group rounded-xl border bg-app-bg ${invalid ? 'border-red-500' : 'border-border'}`}
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-3 focus-visible:outline-2 focus-visible:outline-primary">
              <span className="min-w-0">
                <span className="block break-words text-sm font-bold">
                  {exercise?.name ?? 'Bài không còn trong thư viện'}
                </span>
                <span className="mt-1 block text-xs text-text-muted">
                  {slot.planned_sets || '…'} hiệp × {slot.rep_range_min || '…'}–
                  {slot.rep_range_max || '…'} lần · Nghỉ {slot.rest_seconds}{' '}
                  giây
                </span>
                {invalid && (
                  <span className="mt-1 block text-sm font-medium group-open:hidden">
                    {issue.message}
                  </span>
                )}
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold">
                <Pencil aria-hidden="true" className="size-4" />
                <span className="group-open:hidden">Sửa</span>
                <span className="hidden group-open:inline">Đóng</span>
              </span>
            </summary>
            <div className="grid min-w-0 gap-3 border-t border-border p-3">
              {choices.length > (unavailable ? 0 : 1) ? (
                <Select
                  label="Đổi bài"
                  className="w-full"
                  value={slot.exercise_id}
                  onChange={(event) =>
                    update(dayIndex, slotIndex, {
                      exercise_id: event.target.value
                    })
                  }
                >
                  {unavailable && (
                    <option value={slot.exercise_id} disabled>
                      Chọn bài khác
                    </option>
                  )}
                  {choices.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </Select>
              ) : (
                <p className="text-xs text-text-muted">
                  Chưa có bài tương đương với dụng cụ này.
                </p>
              )}
              {import.meta.env.VITE_WORKOUT_SWAP_ENABLED === 'true' &&
                !issue &&
                !unavailable &&
                choices.length > 1 &&
                (selected ? (
                  <StarterSwapPanel
                    plan={plan}
                    catalog={catalog}
                    day={dayIndex}
                    slot={slotIndex}
                    onClose={() => setSelection(undefined)}
                    onApply={(next) => {
                      setSelection(undefined);
                      onChange(next);
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setSelection({
                        plan,
                        catalog,
                        day: dayIndex,
                        slot: slotIndex
                      })
                    }
                    className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-2 py-2 text-sm font-semibold hover:bg-card-hover"
                  >
                    <Sparkles className="size-4" aria-hidden="true" /> Gợi ý đổi
                    bài bằng AI
                  </button>
                ))}
              <fieldset className="grid min-w-0 grid-cols-3 gap-2">
                <legend className="sr-only">Hiệp và số lần mỗi hiệp</legend>
                {fields.map(({ key, label, max }) => (
                  <label
                    key={key}
                    className="grid min-w-0 gap-1 text-xs font-semibold"
                  >
                    <span>{label}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      step="1"
                      min="1"
                      max={max}
                      required
                      aria-invalid={invalid || undefined}
                      aria-describedby={
                        invalid ? 'starter-plan-error' : undefined
                      }
                      className="min-h-11 w-full min-w-0 rounded-lg border border-border bg-panel-bg px-2 text-base text-text-main focus-visible:outline-2 focus-visible:outline-primary"
                      value={slot[key] || ''}
                      onChange={(event) =>
                        update(dayIndex, slotIndex, {
                          [key]: Number(event.target.value)
                        })
                      }
                    />
                  </label>
                ))}
              </fieldset>
              {invalid && (
                <p className="text-sm font-medium">{issue.message}</p>
              )}
            </div>
          </details>
        );
      }}
    />
  );
}
