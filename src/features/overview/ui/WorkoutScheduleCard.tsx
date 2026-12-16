import { useState } from 'react';
import { Card } from '../../../shared/ui/Card';
import { toLocalDateKey } from '../../tracker/model/analytics';
import type { WorkoutScheduleOverride } from '../../tracker/model/types';
import type {
  getWorkoutScheduleOverview,
  WorkoutOccurrence
} from '../../workout/model/workout-schedule';

type Schedule = NonNullable<ReturnType<typeof getWorkoutScheduleOverview>>;
type Props = {
  schedule: Schedule;
  latestName?: string;
  previewMove: (move: WorkoutScheduleOverride) => Schedule | null;
  onMove: (move: WorkoutScheduleOverride) => boolean;
  onCancelMove: (dayId: string, fromDate: string) => boolean;
  onStart?: (dayId: string) => void;
};

const muted = 'text-[var(--color-text-muted)]';
const button =
  'min-h-10 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm font-semibold hover:bg-[var(--color-card-hover)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]';
const keyFor = (entry: WorkoutOccurrence) =>
  JSON.stringify([entry.day.id, entry.fromDate]);

function DayLabel({ date }: { date: string }) {
  return (
    <time dateTime={date}>
      {date.slice(8, 10)}/{date.slice(5, 7)}
    </time>
  );
}

export default function WorkoutScheduleCard({
  schedule,
  latestName,
  previewMove,
  onMove,
  onCancelMove,
  onStart
}: Props) {
  const [draft, setDraft] = useState<{
    occurrence: WorkoutOccurrence;
    target: string;
  }>();
  const [error, setError] = useState(false);
  const [message, setMessage] = useState('');
  const move = draft && {
    workout_day_id: draft.occurrence.day.id,
    from_date: draft.occurrence.fromDate,
    to_date: draft.target
  };
  const preview = move && previewMove(move);
  const { latest, missed, upcoming, rotationDays, mode, today } = schedule;
  const firstToday = new Map<string, WorkoutOccurrence>();
  for (const entry of upcoming) {
    if (entry.date === today && !firstToday.has(entry.day.id))
      firstToday.set(entry.day.id, entry);
  }

  return (
    <section aria-labelledby="workout-schedule-heading" className="min-w-0">
      <Card className="h-full space-y-4 p-4 sm:p-6">
        <div>
          <h2 id="workout-schedule-heading" className="text-lg font-semibold">
            Lịch tập
          </h2>
          <p className={`mt-1 text-sm ${muted}`}>
            {latest ? (
              <>
                Buổi gần nhất đã hoàn thành{' '}
                <strong className="font-medium text-[var(--color-text-main)]">
                  {latestName}
                </strong>{' '}
                · <DayLabel date={toLocalDateKey(latest.start_time)} />
              </>
            ) : (
              'Chưa có buổi hoàn thành trong giáo án này.'
            )}
          </p>
        </div>

        {mode === 'rotation' ? (
          <section aria-label="Thứ tự tập tiếp theo">
            <h3 className="text-sm font-semibold">Thứ tự tập tiếp theo</h3>
            {rotationDays.length ? (
              <ol className="mt-2 grid gap-1.5 text-sm">
                {rotationDays.map((day, index) => (
                  <li
                    key={day.id}
                    className="flex min-w-0 flex-wrap items-baseline gap-x-2 [overflow-wrap:anywhere]"
                  >
                    <span className="min-w-0">{day.name}</span>
                    {index === 0 && (
                      <span className="text-xs font-semibold text-[var(--color-primary)]">
                        Kế tiếp
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className={`mt-2 text-sm ${muted}`}>
                Chưa có buổi nào để xoay vòng.
              </p>
            )}
            {rotationDays.length > 0 && (
              <p className={`mt-2 text-sm ${muted}`}>
                Ngày nghỉ giữ nguyên buổi kế tiếp.
              </p>
            )}
          </section>
        ) : (
          <>
            <section aria-label="Buổi chưa ghi theo lịch">
              <h3 className="text-sm font-semibold">Buổi chưa ghi theo lịch</h3>
              {missed.length ? (
                <ul className="mt-2 grid gap-2">
                  {missed.map((entry) => (
                    <li
                      key={keyFor(entry)}
                      className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <span className="min-w-0 [overflow-wrap:anywhere]">
                        {entry.day.name}{' '}
                        <span className={muted}>
                          · <DayLabel date={entry.date} />
                        </span>
                      </span>
                      <button
                        type="button"
                        className={button}
                        aria-label={`Dời ${entry.day.name}`}
                        aria-expanded={
                          draft
                            ? keyFor(draft.occurrence) === keyFor(entry)
                            : false
                        }
                        onClick={() => {
                          setDraft({ occurrence: entry, target: today });
                          setError(false);
                          setMessage('');
                        }}
                      >
                        Dời buổi
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={`mt-2 text-sm ${muted}`}>
                  Chưa thấy buổi nào bị lỡ trong 7 ngày qua.
                </p>
              )}
            </section>

            {draft && move && (
              <form
                className="grid gap-3 rounded-xl border border-[var(--color-border)] p-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!preview || !onMove(move)) {
                    setError(true);
                    return;
                  }
                  setMessage(
                    `Đã dời ${draft.occurrence.day.name} đến ${draft.target.slice(8, 10)}/${draft.target.slice(5, 7)}.`
                  );
                  setDraft(undefined);
                }}
              >
                <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">
                  Dời {draft.occurrence.day.name} ·{' '}
                  <DayLabel date={draft.occurrence.date} />
                </h3>
                <label className="grid gap-1 text-sm">
                  Ngày tập mới
                  <input
                    className="min-h-10 min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-app-bg)] px-3 focus-visible:outline-2 focus-visible:outline-[var(--color-primary)]"
                    type="date"
                    required
                    min={today}
                    value={draft.target}
                    onChange={(event) => {
                      setDraft({ ...draft, target: event.target.value });
                      setError(false);
                    }}
                  />
                </label>
                {preview && (
                  <section aria-label="Lịch nếu dời" className="space-y-1.5">
                    <h4 className="text-sm font-semibold">Lịch nếu dời</h4>
                    <ul className="grid gap-1.5 text-sm">
                      {preview.upcoming.map((entry) => (
                        <li
                          key={keyFor(entry)}
                          className="flex items-baseline gap-3"
                        >
                          <span className={`shrink-0 ${muted}`}>
                            <DayLabel date={entry.date} />
                          </span>
                          <span className="min-w-0 [overflow-wrap:anywhere]">
                            {entry.day.name}
                            {entry.day.id === move.workout_day_id &&
                              entry.fromDate === move.from_date && (
                                <span className="ml-2 text-xs text-[var(--color-primary)]">
                                  Buổi dời
                                </span>
                              )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {!preview && draft.target && (
                  <p className={`text-sm ${muted}`}>
                    Chọn ngày từ hôm nay mà buổi này còn có thể xếp lịch.
                  </p>
                )}
                {error && (
                  <p role="alert" className="text-sm text-red-300">
                    Chưa dời được buổi tập. Kiểm tra lại ngày và lịch hiện tại.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={!preview}
                    className="min-h-10 rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-sm font-semibold text-on-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] disabled:opacity-50"
                  >
                    Xác nhận dời
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={() => setDraft(undefined)}
                  >
                    Đóng xem trước
                  </button>
                </div>
              </form>
            )}
            {message && (
              <p role="status" className="text-sm text-[var(--color-primary)]">
                {message}
              </p>
            )}

            <section aria-label="Lịch sắp tới">
              <h3 className="text-sm font-semibold">Lịch sắp tới</h3>
              {upcoming.length ? (
                <ul className="mt-2 divide-y divide-[var(--color-border)]">
                  {upcoming.map((entry) => {
                    const moved = entry.fromDate !== entry.date;
                    const canStart =
                      onStart && firstToday.get(entry.day.id) === entry;
                    return (
                      <li
                        key={keyFor(entry)}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                      >
                        <span className="min-w-0 [overflow-wrap:anywhere]">
                          <span className={muted}>
                            <DayLabel date={entry.date} /> ·{' '}
                          </span>
                          {entry.day.name}
                          {moved && (
                            <span className="ml-2 text-xs text-[var(--color-primary)]">
                              Đã dời từ <DayLabel date={entry.fromDate} />
                            </span>
                          )}
                          {entry.date === today && onStart && !canStart && (
                            <span className={`ml-2 text-xs ${muted}`}>
                              Tập sau lượt trước
                            </span>
                          )}
                        </span>
                        {(canStart || moved) && (
                          <span className="flex flex-wrap items-center gap-2">
                            {canStart && (
                              <button
                                type="button"
                                className={button}
                                onClick={() => onStart(entry.day.id)}
                              >
                                Tập {entry.day.name}
                              </button>
                            )}
                            {moved && (
                              <button
                                type="button"
                                className={button}
                                aria-label={`Hủy dời ${entry.day.name}`}
                                onClick={() =>
                                  setMessage(
                                    onCancelMove(entry.day.id, entry.fromDate)
                                      ? `Đã hủy dời ${entry.day.name}.`
                                      : 'Buổi đã ghi hoặc đang tập được giữ nguyên.'
                                  )
                                }
                              >
                                Hủy dời
                              </button>
                            )}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className={`mt-2 text-sm ${muted}`}>
                  Chưa có buổi tập trong 7 ngày tới.
                </p>
              )}
            </section>
          </>
        )}
      </Card>
    </section>
  );
}
