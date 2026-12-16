import { Card } from '../../../shared/ui/Card';
import type { Exercise } from '../../tracker/model/types';
import type { getWeeklySummary } from '../model/weekly-summary';

type Props = {
  summary: ReturnType<typeof getWeeklySummary>;
  exercises: Exercise[];
};
const number = new Intl.NumberFormat('vi-VN', { maximumSignificantDigits: 21 });
const muted = 'text-[var(--color-text-muted)]';
const shortDate = (date: string) => date.slice(8, 10) + '/' + date.slice(5, 7);

export default function WeeklySummaryCard({ summary, exercises }: Props) {
  const names = new Map(
    exercises.map((exercise) => [exercise.id, exercise.name])
  );
  const {
    fromDate,
    throughDate,
    completedWorkouts,
    repImprovements,
    daysWithMealLogs,
    elapsedDays,
    plannedMeals,
    weightDelta
  } = summary;
  const delta = weightDelta === null ? null : Number(weightDelta.toFixed(1));

  return (
    <section aria-labelledby="weekly-summary-heading" className="min-w-0">
      <Card className="h-full space-y-4 p-4 sm:p-6">
        <header>
          <h2 id="weekly-summary-heading" className="text-lg font-semibold">
            Tổng kết tuần
          </h2>
          <p className={`mt-1 text-sm ${muted}`}>
            Từ <time dateTime={fromDate}>{shortDate(fromDate)}</time> đến{' '}
            <time dateTime={throughDate}>{shortDate(throughDate)}</time>
          </p>
        </header>
        <dl className="divide-y divide-[var(--color-border)] text-sm">
          <div className="pb-3">
            <dt className="font-semibold">Tập luyện</dt>
            <dd className={`mt-1 ${muted}`}>
              {completedWorkouts} buổi hoàn thành
            </dd>
          </div>
          <div className="py-3">
            <dt className="font-semibold">Tiến bộ ở cùng mức tạ</dt>
            <dd className="mt-1">
              {repImprovements.length ? (
                <>
                  <ul className="grid gap-2">
                    {repImprovements.map(
                      ({ exerciseId, weight, reps, previousReps }) => (
                        <li
                          key={JSON.stringify([exerciseId, weight])}
                          className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1"
                        >
                          <span className="min-w-0 [overflow-wrap:anywhere]">
                            {names.get(exerciseId) ?? 'Bài tập'}
                          </span>
                          <span className="min-w-0 font-medium tabular-nums text-[var(--color-primary)] [overflow-wrap:anywhere]">
                            {number.format(weight)} kg · {previousReps} → {reps}{' '}
                            reps
                          </span>
                        </li>
                      )
                    )}
                  </ul>
                  <p className={`mt-2 text-xs ${muted}`}>
                    Mốc so là số reps tốt nhất trước tuần. Với mức tạ mới, mốc
                    là buổi đầu có ghi mức đó.
                  </p>
                </>
              ) : (
                <p className={muted}>Chưa ghi nhận tăng reps ở cùng mức tạ.</p>
              )}
            </dd>
          </div>
          <div className={delta === null ? 'pt-3' : 'py-3'}>
            <dt className="font-semibold">Nhật ký ăn</dt>
            <dd className={`mt-1 space-y-1 ${muted}`}>
              <p>
                {daysWithMealLogs}/{elapsedDays} ngày có ghi món đã ăn
              </p>
              {plannedMeals.total > 0 && (
                <>
                  <p>
                    {plannedMeals.handled}/{plannedMeals.total} bữa theo kế
                    hoạch đã xử lý
                  </p>
                  <p className="text-xs">
                    Đã xử lý gồm bữa đã ghi hết, dời hết hoặc đóng bữa.
                  </p>
                </>
              )}
            </dd>
          </div>
          {delta !== null && (
            <div className="pt-3">
              <dt className="font-semibold">Cân nặng trong tuần</dt>
              <dd className={`mt-1 ${muted}`}>
                {delta < 0 ? '−' : delta > 0 ? '+' : ''}
                {number.format(Math.abs(delta))} kg từ lần cân đầu tuần
              </dd>
            </div>
          )}
        </dl>
      </Card>
    </section>
  );
}
