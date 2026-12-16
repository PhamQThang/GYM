import { useRef, useState } from 'react';
import { ChevronRight, Dumbbell } from 'lucide-react';
import type { WorkoutHistoryData } from '../../tracker/model/types';
import {
  durationMinutes,
  formatVietnamDate,
  derivePRsInSession
} from '../../tracker/model/analytics';
import { Card } from '../../../shared/ui/Card';
import WorkoutDetail from '../../workout/ui/WorkoutDetail';
import {
  getWorkoutDateKey,
  getWorkoutExerciseGroups,
  type WorkoutHistoryEntry
} from '../model/workout-history';
import {
  getWorkoutCalendarMonth,
  shiftWorkoutMonth
} from '../model/workout-calendar';
import WorkoutCalendar from './WorkoutCalendar';

interface WorkoutHistoryProps extends Omit<
  WorkoutHistoryData,
  'workoutHistory'
> {
  entries: WorkoutHistoryEntry[];
}

export default function WorkoutHistory({
  entries,
  setHistory,
  workoutDays,
  workoutExercises,
  exercises
}: WorkoutHistoryProps) {
  const todayDateKey = getWorkoutDateKey(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState(todayDateKey);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null
  );
  const restoreFocusTo = useRef<string | null>(null);
  const selectedEntry = entries.find(
    ({ session }) => session.id === selectedSessionId
  );

  if (selectedEntry) {
    return (
      <WorkoutDetail
        entry={selectedEntry}
        setHistory={setHistory}
        workoutDays={workoutDays}
        workoutExercises={workoutExercises}
        exercises={exercises}
        onBack={() => {
          restoreFocusTo.current = selectedEntry.session.id;
          setSelectedSessionId(null);
        }}
      />
    );
  }

  const monthKey = selectedDateKey.slice(0, 7);
  const month = getWorkoutCalendarMonth(monthKey, entries);
  const dayEntries =
    month.days.find(({ dateKey }) => dateKey === selectedDateKey)?.entries ??
    [];

  return (
    <div className="space-y-5 pb-12 animate-in fade-in duration-500">
      <header className="intro-surface rounded-3xl border border-border px-5 py-5 sm:px-8">
        <h1 className="text-3xl font-bold tracking-tight">Lịch sử tập luyện</h1>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <WorkoutCalendar
          month={month}
          monthKey={monthKey}
          selectedDateKey={selectedDateKey}
          todayDateKey={todayDateKey}
          onChangeMonth={(months) =>
            setSelectedDateKey(shiftWorkoutMonth(monthKey, months) + '-01')
          }
          onSelectDate={setSelectedDateKey}
        />

        <section
          className="min-w-0 space-y-3"
          aria-labelledby="workout-history-day"
        >
          <h2 id="workout-history-day" className="text-lg font-bold">
            <time dateTime={selectedDateKey}>
              {formatVietnamDate(selectedDateKey)}
            </time>
          </h2>
          {dayEntries.length === 0 && (
            <Card className="py-8 text-center text-sm text-text-muted">
              Không có buổi tập nào trong ngày này.
            </Card>
          )}

          {dayEntries.map((entry) => {
            const { session, completedSets, totalVolume } = entry;
            const day = workoutDays.find(
              ({ id }) => id === session.workout_day_id
            );
            const name = session.workout_day_name ?? day?.name ?? 'Buổi tập';
            const exerciseGroups = getWorkoutExerciseGroups(
              entry,
              workoutExercises,
              exercises
            );
            const prCount = derivePRsInSession(
              completedSets,
              setHistory,
              workoutExercises
            ).size;

            return (
              <article
                key={session.id}
                className="min-w-0 space-y-3 rounded-2xl border border-border bg-panel-bg p-3 sm:p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Dumbbell
                      className="hidden size-5 shrink-0 text-primary sm:block"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <h3 className="break-words font-bold leading-tight">
                        {name}
                      </h3>
                      {session.status !== 'COMPLETED' && (
                        <span className="mt-1 inline-block rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold">
                          Chưa hoàn thành
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    ref={(button) => {
                      if (button && restoreFocusTo.current === session.id) {
                        restoreFocusTo.current = null;
                        button.focus();
                      }
                    }}
                    type="button"
                    aria-label={`Xem chi tiết ${name}`}
                    onClick={() => setSelectedSessionId(session.id)}
                    className="inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg px-1 text-xs font-semibold text-primary hover:bg-card-hover sm:px-2"
                  >
                    Xem chi tiết
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </button>
                </div>

                {exerciseGroups.length > 0 ? (
                  <ul className="divide-y divide-border border-y border-border text-sm">
                    {exerciseGroups.map(({ slotId, exerciseName, sets }) => (
                      <li key={slotId} className="py-2">
                        <p className="break-words font-medium">
                          {exerciseName}
                        </p>
                        <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-text-muted">
                          {sets.map((set) => (
                            <li key={set.id}>
                              {set.weight.toLocaleString('vi-VN')} kg ×{' '}
                              {set.reps}
                            </li>
                          ))}
                        </ul>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-text-muted">
                    Chưa có hiệp nào được ghi.
                  </p>
                )}

                <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-muted">
                  <span>
                    Khối lượng {totalVolume.toLocaleString('vi-VN')} kg
                  </span>
                  {session.end_time && (
                    <span>
                      {durationMinutes(session.start_time, session.end_time)}{' '}
                      phút
                    </span>
                  )}
                  {prCount > 0 && (
                    <span className="font-semibold text-primary">
                      +{prCount} PR
                    </span>
                  )}
                </p>
              </article>
            );
          })}
        </section>
      </div>
    </div>
  );
}
