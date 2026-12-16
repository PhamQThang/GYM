import { useId, useRef, useState } from 'react';
import { Card } from '../../../shared/ui/Card';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import {
  STARTER_EQUIPMENT,
  STARTER_FREQUENCIES,
  STARTER_GOALS,
  suggestStarterPlan,
  type StarterPlanPreferences
} from '../model/starter-plan';

const field =
  'min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-app-bg)] px-3 py-2 text-sm';
const secondary =
  'min-h-11 rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold hover:bg-[var(--color-card-hover)]';
const primary =
  'min-h-11 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-bold text-on-primary hover:brightness-110';

export default function StarterPlanForm({
  onUse,
  onManual,
  onBack
}: {
  onUse: (preferences: StarterPlanPreferences, startNow: boolean) => boolean;
  onManual: () => void;
  onBack?: () => void;
}) {
  const id = useId();
  const exercises = useTrackerStore((state) => state.exercises);
  const goal = useTrackerStore((state) => state.user.goal_type);
  const [preferences, setPreferences] = useState<StarterPlanPreferences>({
    frequency: 3,
    goal: goal ?? 'Maintenance',
    equipment: 'gym'
  });
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState(false);
  const submitting = useRef(false);
  const plan = preview ? suggestStarterPlan(preferences, exercises) : null;

  function change<K extends keyof StarterPlanPreferences>(
    key: K,
    value: StarterPlanPreferences[K]
  ) {
    setPreferences((current) => ({ ...current, [key]: value }));
    setPreview(false);
    setError(false);
  }

  function applyPlan(startNow: boolean) {
    if (submitting.current) return;
    submitting.current = true;
    if (!onUse(preferences, startNow)) {
      submitting.current = false;
      setError(true);
    }
  }

  return (
    <div className="grid gap-4">
      <Card>
        <h2 className="text-xl font-bold">Gợi ý giáo án</h2>
        <form
          className="mt-4 grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setPreview(true);
          }}
        >
          <div className="grid gap-3 md:grid-cols-3">
            <div className="grid gap-1 text-sm font-semibold">
              <label htmlFor={`${id}-frequency`}>Số buổi mỗi tuần</label>
              <select
                id={`${id}-frequency`}
                className={field}
                value={preferences.frequency}
                onChange={(event) =>
                  change(
                    'frequency',
                    Number(
                      event.target.value
                    ) as StarterPlanPreferences['frequency']
                  )
                }
              >
                {STARTER_FREQUENCIES.map((frequency) => (
                  <option key={frequency} value={frequency}>
                    {frequency} buổi
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1 text-sm font-semibold">
              <label htmlFor={`${id}-goal`}>Mục tiêu</label>
              <select
                id={`${id}-goal`}
                className={field}
                value={preferences.goal}
                onChange={(event) =>
                  change(
                    'goal',
                    event.target.value as StarterPlanPreferences['goal']
                  )
                }
              >
                {STARTER_GOALS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1 text-sm font-semibold">
              <label htmlFor={`${id}-equipment`}>Dụng cụ</label>
              <select
                id={`${id}-equipment`}
                className={field}
                value={preferences.equipment}
                onChange={(event) =>
                  change(
                    'equipment',
                    event.target.value as StarterPlanPreferences['equipment']
                  )
                }
              >
                {Object.entries(STARTER_EQUIPMENT).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {!preview && <button className={primary}>Xem gợi ý</button>}
            <button type="button" className={secondary} onClick={onManual}>
              Tạo giáo án thủ công
            </button>
            {onBack && (
              <button type="button" className={secondary} onClick={onBack}>
                Về lịch trình
              </button>
            )}
          </div>
        </form>
      </Card>
      {preview && !plan && (
        <Card>
          <p role="status">
            Thư viện chưa có đủ bài đang bật cho bộ dụng cụ này. Bạn có thể chọn
            dụng cụ khác hoặc tạo giáo án thủ công.
          </p>
        </Card>
      )}
      {plan && (
        <Card className="grid gap-4">
          <div>
            <h3 className="text-lg font-bold">{plan.name}</h3>
            <p className="mt-1 text-sm text-[var(--color-text-muted)]">
              Tập theo thứ tự các buổi. Bạn có thể đổi thứ tự, lịch, bài tập và
              số hiệp sau khi lưu.
            </p>
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-400">
              Chưa tạo được giáo án. Vui lòng kiểm tra thư viện và thử lại.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primary}
              onClick={() => applyPlan(true)}
            >
              Lưu và bắt đầu buổi 1
            </button>
            <button
              type="button"
              className={secondary}
              onClick={() => applyPlan(false)}
            >
              Dùng giáo án
            </button>
          </div>
          <ol className="grid gap-2 sm:grid-cols-2">
            {plan.days.map((day, index) => (
              <li
                key={day.name}
                className="rounded-xl border border-[var(--color-border)] p-3"
              >
                <h4 className="font-semibold">
                  Buổi {index + 1} · {day.name}
                </h4>
                <ul className="mt-1 space-y-1 text-sm text-[var(--color-text-muted)]">
                  {day.exercises.map((exercise) => (
                    <li key={exercise.id}>{exercise.name}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <p className="text-sm text-[var(--color-text-muted)]">
            Mỗi bài {plan.prescription.planned_sets} hiệp ×{' '}
            {plan.prescription.rep_range_min}–{plan.prescription.rep_range_max}{' '}
            rep.
          </p>
        </Card>
      )}
    </div>
  );
}
