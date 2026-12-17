import { useId, useRef, useState } from 'react';
import { Card } from '../../../shared/ui/Card';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import {
  STARTER_EQUIPMENT,
  STARTER_FREQUENCIES,
  STARTER_GOALS,
  getStarterPlanIssue,
  suggestStarterPlan,
  type StarterPlan,
  type StarterPlanPreferences
} from '../model/starter-plan';
import StarterPlanEditor from './StarterPlanEditor';

const secondary =
  'min-h-11 rounded-xl border border-border px-4 py-2 text-sm font-semibold hover:bg-card-hover disabled:opacity-50';
const primary =
  'min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-on-primary hover:brightness-110 disabled:opacity-50';

function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-semibold text-sm">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex min-h-11 grow cursor-pointer"
          >
            <input
              type="radio"
              className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
              name={id}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span className="flex flex-1 items-center justify-center rounded-xl border border-border bg-app-bg px-2 py-2 text-center text-sm font-medium peer-checked:border-primary peer-checked:bg-primary peer-checked:font-bold peer-checked:text-on-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export default function StarterPlanForm({
  onUse,
  onManual,
  onBack
}: {
  onUse: (plan: StarterPlan, startNow: boolean) => boolean;
  onManual: () => void;
  onBack?: () => void;
}) {
  const exercises = useTrackerStore((state) => state.exercises);
  const goal = useTrackerStore((state) => state.user.goal_type);
  const inProgress = useTrackerStore((state) => Boolean(state.activeSession));
  const [preferences, setPreferences] = useState<StarterPlanPreferences>({
    frequency: 3,
    goal: goal ?? 'Maintenance',
    equipment: 'gym'
  });
  const [plan, setPlan] = useState<StarterPlan | null>();
  const [edited, setEdited] = useState(false);
  const [error, setError] = useState(false);
  const submitting = useRef(false);

  function change(patch: Partial<StarterPlanPreferences>) {
    setPreferences((current) => ({ ...current, ...patch }));
    setPlan(undefined);
  }

  if (!plan) {
    return (
      <Card className="mx-auto max-w-2xl space-y-5">
        <div>
          <h2 className="text-xl font-bold">Gợi ý giáo án</h2>
          <p className="mt-1 text-sm text-text-muted">
            Chọn lịch phù hợp rồi chỉnh từng bài trước khi lưu.
          </p>
        </div>
        <Choices
          label="Số buổi mỗi tuần"
          value={preferences.frequency}
          options={STARTER_FREQUENCIES.map((value) => ({
            value,
            label: `${value} buổi`
          }))}
          onChange={(frequency) => change({ frequency })}
        />
        <Choices
          label="Mục tiêu"
          value={preferences.goal}
          options={STARTER_GOALS}
          onChange={(goal) => change({ goal })}
        />
        <Choices
          label="Dụng cụ"
          value={preferences.equipment}
          options={(
            Object.keys(
              STARTER_EQUIPMENT
            ) as StarterPlanPreferences['equipment'][]
          ).map((value) => ({ value, label: STARTER_EQUIPMENT[value] }))}
          onChange={(equipment) => change({ equipment })}
        />
        {plan === null && (
          <p role="status" className="text-sm">
            Thư viện chưa có đủ bài đang bật cho bộ dụng cụ này. Bạn có thể chọn
            dụng cụ khác hoặc tạo giáo án thủ công.
          </p>
        )}
        <div className="grid gap-2">
          <button
            type="button"
            className={primary}
            onClick={() => setPlan(suggestStarterPlan(preferences, exercises))}
          >
            Xem gợi ý
          </button>
          <button type="button" className={secondary} onClick={onManual}>
            Tạo giáo án thủ công
          </button>
          {onBack && (
            <button type="button" className={secondary} onClick={onBack}>
              Về lịch trình
            </button>
          )}
        </div>
      </Card>
    );
  }

  const issue = getStarterPlanIssue(plan, exercises);
  function applyPlan(draft: StarterPlan, startNow: boolean) {
    if (submitting.current || issue || (startNow && inProgress)) return;
    submitting.current = true;
    if (!onUse(draft, startNow)) {
      submitting.current = false;
      setError(true);
    }
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-text-muted">
          Bản nháp · {STARTER_EQUIPMENT[preferences.equipment]}
        </p>
        <button
          type="button"
          className={secondary}
          onClick={() => {
            if (
              edited &&
              !window.confirm('Bỏ các chỉnh sửa trong bản nháp để chọn lại?')
            )
              return;
            setPlan(undefined);
            setError(false);
            setEdited(false);
          }}
        >
          Đổi lựa chọn
        </button>
      </div>
      <StarterPlanEditor
        plan={plan}
        catalog={exercises}
        issue={issue}
        onChange={(next) => {
          setPlan(next);
          setEdited(true);
          setError(false);
        }}
      />
      {issue && (
        <p
          id="starter-plan-error"
          role="alert"
          className="text-sm font-semibold text-text-main"
        >
          Buổi {issue.dayIndex + 1}, bài {issue.slotIndex + 1}. {issue.message}
        </p>
      )}
      {error && (
        <p role="alert">
          Chưa lưu được giáo án. Hãy kiểm tra thư viện và thử lại.
        </p>
      )}
      {inProgress && (
        <p role="status">
          Bạn có một buổi tập dở. Hãy kết thúc buổi đó trước khi bắt đầu buổi
          mới.
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          className={secondary}
          disabled={!!issue}
          onClick={() => applyPlan(plan, false)}
        >
          Lưu giáo án
        </button>
        <button
          type="button"
          className={primary}
          disabled={!!issue || inProgress}
          onClick={() => applyPlan(plan, true)}
        >
          Lưu và bắt đầu buổi 1
        </button>
      </div>
    </div>
  );
}
