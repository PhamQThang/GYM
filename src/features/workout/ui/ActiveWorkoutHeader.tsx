import { Timer, Volume2, VolumeX, Check } from 'lucide-react';
import { useRestTimer } from '../model/useRestTimer';
import { WorkoutDay } from '../../tracker/model/types';
import { useTrackerStore } from '../../tracker/model/tracker-store';

export default function ActiveWorkoutHeader({
  workoutDay,
  workoutName,
  programPhase,
  onFinish
}: {
  workoutDay: WorkoutDay | undefined;
  workoutName?: string;
  programPhase?: string;
  onFinish: () => void;
}) {
  const { remaining, active: restTimerActive } = useRestTimer();
  const soundEnabled = useTrackerStore(
    (state) => state.user.soundEnabled ?? true
  );
  const updateUser = useTrackerStore((state) => state.updateUser);

  const m = Math.floor(remaining / 60)
    .toString()
    .padStart(2, '0');
  const s = (remaining % 60).toString().padStart(2, '0');

  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-panel-bg)] p-3 sm:p-6 lg:p-8">
      <div className="flex flex-col justify-between gap-2 sm:gap-6 md:flex-row md:items-start">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-primary)] sm:mb-2 sm:text-xs">
            <span className="w-1.5 h-1.5 bg-[var(--color-primary)] rounded-full animate-pulse"></span>
            ĐANG GHI NHẬN{' '}
            {programPhase && (
              <span className="hidden text-[var(--color-text-muted)] sm:inline">
                • {programPhase}
              </span>
            )}
          </div>
          <h2 className="mb-1 text-xl font-bold sm:mb-2 sm:text-3xl">
            {workoutName ?? workoutDay?.name ?? 'Buổi Tập'}
          </h2>
          {workoutDay?.focus && (
            <p className="max-w-xl text-xs text-[var(--color-text-muted)] sm:text-sm">
              Trọng Tâm: {workoutDay?.focus ?? '—'}
            </p>
          )}
          {workoutDay?.notes && (
            <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--color-text-muted)]">
              {workoutDay.notes}
            </p>
          )}
        </div>

        <div className="flex w-full items-center justify-between gap-2 sm:justify-start sm:gap-4 md:w-auto">
          <div className="flex min-w-0 items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-app-bg)] px-2 sm:gap-3 sm:px-4 sm:py-3">
            <div className="hidden size-8 shrink-0 items-center justify-center rounded-full border border-blue-500/30 bg-blue-500/20 sm:flex">
              <Timer className="w-4 h-4 text-blue-400" />
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-[var(--color-text-muted)] sm:text-xs">
                TỰ ĐỘNG NGHỈ
              </div>
              <div className="mt-0.5 text-sm font-bold leading-none tabular-nums sm:text-lg">
                {restTimerActive ? `${m}:${s}` : 'TẮT'}
              </div>
            </div>
            <button
              onClick={() => updateUser({ soundEnabled: !soundEnabled })}
              aria-label={soundEnabled ? 'Tắt âm báo nghỉ' : 'Bật âm báo nghỉ'}
              className={`my-0.5 flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors sm:ml-2 sm:size-8 ${
                soundEnabled
                  ? 'bg-[rgba(74,222,128,0.1)] text-[var(--color-primary)] hover:bg-[rgba(74,222,128,0.2)]'
                  : 'bg-[var(--color-card-bg)] text-[var(--color-text-muted)] hover:bg-[var(--color-card-hover)]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
          </div>

          <button
            onClick={onFinish}
            className="flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] px-3 text-xs font-semibold transition-colors hover:bg-[var(--color-card-hover)] sm:border-transparent sm:bg-[var(--color-primary)] sm:px-8 sm:py-3.5 sm:text-base sm:font-bold sm:text-black sm:hover:bg-[var(--color-primary-dark)]"
          >
            <Check className="hidden size-5 sm:block" />
            Kết Thúc Tập
          </button>
        </div>
      </div>
    </div>
  );
}
