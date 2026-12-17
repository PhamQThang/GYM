import React from 'react';
import {
  Check,
  Copy,
  Trash2,
  History,
  Trophy,
  MoreVertical
} from 'lucide-react';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import type { WorkoutSet } from '../../tracker/model/types';
import { formatSetPerformance } from '../model/workout-rep-history';
import { isValidSetInput } from '../model/workout-validation';

interface SetRowProps {
  workoutSet: WorkoutSet;
  prevPerf: WorkoutSet | null;
  bestRepsByWeight: ReadonlyMap<number, number>;
  isPr?: boolean;
}

const SetRow = React.memo(function SetRow({
  workoutSet,
  prevPerf,
  bestRepsByWeight,
  isPr
}: SetRowProps) {
  const updateSet = useTrackerStore((s) => s.updateSet);
  const completeSet = useTrackerStore((s) => s.completeSet);
  const uncompleteSet = useTrackerStore((s) => s.uncompleteSet);
  const removeSet = useTrackerStore((s) => s.removeSet);
  const duplicateSet = useTrackerStore((s) => s.duplicateSet);

  const isCompleted = workoutSet.status === 'COMPLETED';
  const isPlanned = workoutSet.status === 'PLANNED';

  // UI Buffers to allow empty string edits without pushing NaN to domain state
  const savedWeight = workoutSet.weight;
  const defaultWeight =
    savedWeight === 0 && isPlanned && prevPerf?.weight !== 0 ? '' : savedWeight;

  const DEFAULT_WEIGHT_STEP = 2.5;
  const DEFAULT_REPS_STEP = 1;

  const [localWeight, setLocalWeight] = React.useState<string | number>(
    defaultWeight
  );
  const [localReps, setLocalReps] = React.useState<string | number>(
    workoutSet.reps
  );
  const [isEditingWeight, setIsEditingWeight] = React.useState(false);
  const [isEditingReps, setIsEditingReps] = React.useState(false);
  const [showMenu, setShowMenu] = React.useState(false);
  const [weightError, setWeightError] = React.useState('');
  const [repsError, setRepsError] = React.useState('');
  const historyId = React.useId();
  const previousSummary =
    prevPerf && `Trước ${formatSetPerformance(prevPerf)} rep`;
  const enteredWeight =
    localWeight === '' || weightError ? undefined : Number(localWeight);
  const bestReps =
    enteredWeight === undefined
      ? undefined
      : bestRepsByWeight.get(enteredWeight);

  React.useEffect(() => {
    if (isEditingWeight || weightError) return;
    setLocalWeight((value) =>
      value !== '' && Number(value) === savedWeight ? value : defaultWeight
    );
  }, [savedWeight, defaultWeight, isEditingWeight, weightError]);

  React.useEffect(() => {
    if (isEditingReps || repsError) return;
    setLocalReps(workoutSet.reps);
  }, [workoutSet.reps, isEditingReps, repsError]);

  const handleWeightChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setLocalWeight(val);
    const num = Number(val);
    if (Number.isFinite(num) && num >= 0 && val.trim() !== '') {
      setWeightError('');
      updateSet(workoutSet.id, num, workoutSet.reps);
    } else {
      setWeightError(
        'Tạ phải là số hữu hạn không âm. Giá trị này chưa được lưu.'
      );
    }
  };

  const handleRepsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setLocalReps(val);
    const num = Number(val);
    if (Number.isSafeInteger(num) && num >= 0 && val.trim() !== '') {
      setRepsError('');
      updateSet(workoutSet.id, workoutSet.weight, num);
    } else {
      setRepsError(
        'Reps phải là số nguyên không âm. Giá trị này chưa được lưu.'
      );
    }
  };

  const handleWeightFocus = () => setIsEditingWeight(true);

  const handleRepsFocus = () => setIsEditingReps(true);
  const handleRepsBlur = () => {
    setIsEditingReps(false);
    if (repsError) return;
    setLocalReps(workoutSet.reps);
  };

  const handleWeightStep = (amount: number) => {
    setWeightError('');
    const [coefficient, exponent = '0'] = savedWeight.toString().split('e');
    const decimals =
      (coefficient?.split('.')[1]?.length ?? 0) - Number(exponent);
    const precision = Math.min(100, Math.max(1, decimals));
    const nextVal = Number(
      Math.max(0, savedWeight + amount).toFixed(precision)
    );
    setIsEditingWeight(false);
    setLocalWeight(nextVal);
    updateSet(workoutSet.id, nextVal, workoutSet.reps);
  };

  const handleReusePrevious = (weight: number, reps: number) => {
    setWeightError('');
    setRepsError('');
    setIsEditingWeight(false);
    setIsEditingReps(false);
    setLocalWeight(weight);
    setLocalReps(reps);
    updateSet(workoutSet.id, weight, reps);
  };

  const handleRepsStep = (amount: number) => {
    setRepsError('');
    const nextVal = Math.max(0, workoutSet.reps + amount);
    setIsEditingReps(false);
    setLocalReps(nextVal);
    updateSet(workoutSet.id, workoutSet.weight, nextVal);
  };

  return (
    <div className="flex flex-col gap-1 w-full">
      <div
        className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-xl border bg-[var(--color-app-bg)] p-2 transition-colors md:grid-cols-[1fr_2fr_1fr_0.5fr] md:gap-4 md:p-4 ${
          isCompleted
            ? 'border-[var(--color-primary)]/30 ring-1 ring-[var(--color-primary)]/20'
            : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
        }`}
      >
        {/* Set Number & Previous */}
        <div className="col-span-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 md:col-span-1 md:flex-col">
          <span className="font-bold text-sm tracking-wider">
            HIỆP {workoutSet.set_number}
          </span>
          {(prevPerf || bestReps !== undefined) && (
            <div
              id={historyId}
              className="flex flex-wrap gap-x-2 gap-y-1 text-xs"
            >
              {prevPerf &&
                (isPlanned &&
                isValidSetInput(prevPerf.weight, prevPerf.reps) ? (
                  <button
                    type="button"
                    aria-label={`${previousSummary}. Dùng số buổi trước cho hiệp ${workoutSet.set_number}`}
                    onClick={() =>
                      handleReusePrevious(prevPerf.weight, prevPerf.reps)
                    }
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[var(--color-border)] px-2 text-left text-[var(--color-text-muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
                  >
                    <Copy className="size-3 shrink-0" aria-hidden />{' '}
                    {previousSummary}
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[var(--color-text-muted)]">
                    <History className="size-3 shrink-0" aria-hidden />{' '}
                    {previousSummary}
                  </span>
                ))}
              {enteredWeight !== undefined && bestReps !== undefined && (
                <span className="text-[var(--color-primary)]">
                  {enteredWeight.toLocaleString('vi-VN')} kg · tốt nhất{' '}
                  {bestReps} rep
                </span>
              )}
            </div>
          )}
        </div>

        {/* Inputs */}
        <div className="grid min-w-0 grid-cols-2 items-center gap-2 md:flex md:justify-center md:gap-4">
          {/* Weight Stepper */}
          <div className="flex min-w-0 flex-col items-center">
            <span className="mb-1 text-xs font-semibold text-[var(--color-text-muted)] md:hidden">
              kg
            </span>
            <div className="grid w-full min-w-0 grid-cols-2 gap-1 md:flex md:w-auto md:items-center">
              <button
                disabled={isCompleted}
                onClick={() => handleWeightStep(-DEFAULT_WEIGHT_STEP)}
                className="flex h-8 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-panel-bg)] text-lg font-bold active:bg-[var(--color-border)] disabled:opacity-50 md:size-11 md:shrink-0"
                aria-label={`Giảm tạ ${DEFAULT_WEIGHT_STEP} kg`}
              >
                −
              </button>
              <input
                type="number"
                inputMode="decimal"
                aria-label={`Khối lượng (kg) cho hiệp ${workoutSet.set_number}`}
                aria-describedby={
                  prevPerf || bestReps !== undefined ? historyId : undefined
                }
                value={localWeight}
                aria-invalid={!!weightError}
                onChange={handleWeightChange}
                onFocus={handleWeightFocus}
                onBlur={() => setIsEditingWeight(false)}
                className="order-first col-span-2 h-11 w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-transparent text-center text-lg font-bold outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] md:order-none md:w-20 md:rounded-none md:border-0 md:border-b md:text-2xl"
                disabled={isCompleted}
                placeholder="0"
                min="0"
                step={DEFAULT_WEIGHT_STEP}
              />
              <button
                disabled={isCompleted}
                onClick={() => handleWeightStep(DEFAULT_WEIGHT_STEP)}
                className="flex h-8 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-panel-bg)] text-lg font-bold active:bg-[var(--color-border)] disabled:opacity-50 md:size-11 md:shrink-0"
                aria-label={`Tăng tạ ${DEFAULT_WEIGHT_STEP} kg`}
              >
                +
              </button>
            </div>
            <span className="text-xs text-[var(--color-text-muted)] uppercase tracking-widest mt-1 hidden md:block">
              KG
            </span>
          </div>

          <span className="text-xl text-[var(--color-text-muted)] font-light hidden md:block">
            ×
          </span>

          {/* Reps Stepper */}
          <div className="flex min-w-0 flex-col items-center">
            <span className="mb-1 text-xs font-semibold text-[var(--color-text-muted)] md:hidden">
              Rep
            </span>
            <div className="grid w-full min-w-0 grid-cols-2 gap-1 md:flex md:w-auto md:items-center">
              <button
                disabled={isCompleted}
                onClick={() => handleRepsStep(-DEFAULT_REPS_STEP)}
                className="flex h-8 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-panel-bg)] text-lg font-bold active:bg-[var(--color-border)] disabled:opacity-50 md:size-11 md:shrink-0"
                aria-label={`Giảm ${DEFAULT_REPS_STEP} rep`}
              >
                −
              </button>
              <input
                type="number"
                inputMode="numeric"
                aria-label={`Số lần (reps) cho hiệp ${workoutSet.set_number}`}
                value={localReps}
                aria-invalid={!!repsError}
                onChange={handleRepsChange}
                onFocus={handleRepsFocus}
                onBlur={handleRepsBlur}
                className="order-first col-span-2 h-11 w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-transparent text-center text-lg font-bold outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 md:order-none md:w-20 md:rounded-none md:border-0 md:border-b md:text-2xl"
                disabled={isCompleted}
                placeholder="0"
                min="0"
                step={DEFAULT_REPS_STEP}
              />
              <button
                disabled={isCompleted}
                onClick={() => handleRepsStep(DEFAULT_REPS_STEP)}
                className="flex h-8 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-panel-bg)] text-lg font-bold active:bg-[var(--color-border)] disabled:opacity-50 md:size-11 md:shrink-0"
                aria-label={`Tăng ${DEFAULT_REPS_STEP} rep`}
              >
                +
              </button>
            </div>
            <span className="text-xs text-[var(--color-text-muted)] uppercase tracking-widest mt-1 hidden md:block">
              REPS
            </span>
          </div>
        </div>

        {/* Complete Button & Menu Trigger */}
        <div className="flex items-center justify-end gap-1 md:justify-center md:gap-2">
          {isCompleted ? (
            <div className="relative">
              {isPr && (
                <div
                  className="absolute -left-6 top-1/2 -translate-y-1/2 flex items-center justify-center text-[var(--color-primary)] bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/30 px-1 py-1 rounded"
                  title="Personal Record"
                >
                  <Trophy className="w-3 h-3" />
                </div>
              )}
              <button
                aria-label={`Bỏ hoàn thành hiệp ${workoutSet.set_number}`}
                onClick={() => uncompleteSet(workoutSet.id)}
                title="Bỏ hoàn thành"
                className="w-11 h-11 md:w-12 md:h-12 bg-[var(--color-primary)]/20 text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-on-primary rounded-xl flex items-center justify-center transition-colors group outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
              >
                <Check className="w-5 h-5 md:w-6 md:h-6 group-hover:scale-110 transition-transform" />
              </button>
            </div>
          ) : (
            <button
              aria-label={`Hoàn thành hiệp ${workoutSet.set_number}`}
              onClick={() => completeSet(workoutSet.id)}
              disabled={
                workoutSet.reps <= 0 ||
                !Number.isSafeInteger(workoutSet.reps) ||
                !!weightError ||
                !!repsError
              }
              className="w-11 h-11 md:w-12 md:h-12 bg-[var(--color-card-bg)] hover:bg-[var(--color-primary)] text-[var(--color-text-muted)] hover:text-on-primary rounded-xl border border-[var(--color-border)] hover:border-[var(--color-primary)] transition-all flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed group outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
            >
              <Check className="w-5 h-5 md:w-6 md:h-6 group-hover:scale-110 transition-transform" />
            </button>
          )}

          {/* Mobile Menu Trigger */}
          <button
            onClick={() => setShowMenu(!showMenu)}
            className="md:hidden flex items-center justify-center w-11 h-11 text-[var(--color-text-muted)] active:bg-[var(--color-card-bg)] rounded-xl"
            aria-label="Tùy chọn hiệp"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>

        {/* Actions Desktop */}
        <div className="hidden md:flex flex-col gap-2 justify-center ml-2 border-l border-[var(--color-border)] pl-4">
          <button
            aria-label={`Sao chép hiệp ${workoutSet.set_number}`}
            onClick={() => duplicateSet(workoutSet.id)}
            className="p-1.5 text-[var(--color-text-muted)] hover:text-text-main rounded hover:bg-[var(--color-card-bg)] transition-colors outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
            title="Sao Chép"
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            aria-label={`Xóa hiệp ${workoutSet.set_number}`}
            onClick={() => removeSet(workoutSet.id)}
            className="p-1.5 text-[var(--color-text-muted)] hover:text-red-400 rounded hover:bg-[var(--color-card-bg)] transition-colors outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
            title="Xóa"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {(weightError || repsError) && (
        <p role="alert" className="text-sm text-red-400">
          {weightError || repsError}
        </p>
      )}

      {/* Actions Mobile (Inline Popover Equivalent) */}
      {showMenu && (
        <div className="md:hidden flex items-center gap-2 p-2 bg-[var(--color-panel-bg)] rounded-xl border border-[var(--color-border)] animate-in slide-in-from-top-2">
          <button
            onClick={() => {
              duplicateSet(workoutSet.id);
              setShowMenu(false);
            }}
            className="flex-1 flex items-center justify-center gap-2 py-3 px-4 bg-[var(--color-card-bg)] active:bg-[var(--color-border)] rounded-lg font-semibold border border-[var(--color-border)]"
          >
            <Copy className="w-4 h-4" /> Sao chép hiệp
          </button>
          <button
            onClick={() => {
              removeSet(workoutSet.id);
              setShowMenu(false);
            }}
            className="flex-1 flex items-center justify-center gap-2 py-3 px-4 bg-red-500/10 text-red-400 active:bg-red-500/20 rounded-lg font-semibold border border-red-500/20"
          >
            <Trash2 className="w-4 h-4" /> Xóa hiệp
          </button>
        </div>
      )}
    </div>
  );
});

export default SetRow;
