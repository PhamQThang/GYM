import { useState } from 'react';
import {
  ChevronRight,
  Dumbbell,
  Timer,
  TrendingUp,
  BarChart3,
  Trophy
} from 'lucide-react';
import type { WorkoutHistoryData } from '../../tracker/model/types';
import {
  durationMinutes,
  formatVietnamDate,
  derivePRsInSession
} from '../../tracker/model/analytics';
import { Card } from '../../../shared/ui/Card';
import WorkoutDetail from '../../workout/ui/WorkoutDetail';
import type { WorkoutHistoryEntry } from '../model/workout-history';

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
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null
  );

  const completedCount = entries.filter(
    ({ session }) => session.status === 'COMPLETED'
  ).length;

  if (selectedSessionId) {
    const entry = entries.find(
      ({ session }) => session.id === selectedSessionId
    );
    if (entry) {
      return (
        <WorkoutDetail
          entry={entry}
          setHistory={setHistory}
          workoutDays={workoutDays}
          workoutExercises={workoutExercises}
          exercises={exercises}
          onBack={() => setSelectedSessionId(null)}
        />
      );
    }
  }

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-500">
      <header className="intro-surface rounded-3xl border border-[var(--color-border)] px-5 py-6 sm:px-8">
        <h1 className="mb-1 text-3xl font-bold tracking-tight">
          Lịch sử tập luyện
        </h1>
        <p className="text-sm text-[var(--color-text-muted)]">
          {completedCount} buổi tập đã hoàn thành
        </p>
      </header>

      {/* Empty state */}
      {entries.length === 0 && (
        <Card className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-16 h-16 rounded-full bg-[var(--color-card-bg)] border border-[var(--color-border)] flex items-center justify-center mb-6">
            <Dumbbell className="w-7 h-7 text-[var(--color-text-muted)]" />
          </div>
          <h3 className="text-xl font-bold mb-2">Chưa Có Lịch Sử</h3>
          <p className="text-sm text-[var(--color-text-muted)] max-w-xs">
            Ghi một hiệp hoàn thành để buổi tập xuất hiện tại đây.
          </p>
        </Card>
      )}

      {/* Session list */}
      {entries.length > 0 && (
        <div className="space-y-4">
          {entries.map(({ session, completedSets, dateKey, totalVolume }) => {
            const day = workoutDays.find(
              (d) => d.id === session.workout_day_id
            );
            const exerciseIds = new Set(
              completedSets
                .map((s) => {
                  const we = workoutExercises.find(
                    (we) => we.id === s.workout_exercise_id
                  );
                  return we?.exercise_id;
                })
                .filter(Boolean)
            );
            const minutes = durationMinutes(
              session.start_time,
              session.end_time
            );
            const prCount = derivePRsInSession(
              completedSets,
              setHistory,
              workoutExercises
            ).size;

            return (
              <button
                key={session.id}
                onClick={() => setSelectedSessionId(session.id)}
                className="w-full text-left bg-[var(--color-panel-bg)] border border-[var(--color-border)] rounded-2xl overflow-hidden hover:border-[var(--color-primary)]/40 hover:bg-[var(--color-card-bg)] transition-all group"
              >
                {/* Session top bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 border-b border-[var(--color-border)]">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/20 flex items-center justify-center shrink-0">
                      <Dumbbell className="w-5 h-5 text-[var(--color-primary)]" />
                    </div>
                    <div>
                      <h3 className="font-bold text-base leading-tight">
                        {session.workout_day_name ?? day?.name ?? 'Buổi Tập'}
                      </h3>
                      <time
                        dateTime={dateKey}
                        className="mt-0.5 block text-xs uppercase tracking-widest text-[var(--color-text-muted)]"
                      >
                        {formatVietnamDate(dateKey)}
                      </time>
                      {session.status !== 'COMPLETED' && (
                        <span className="mt-2 inline-block rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-semibold">
                          Chưa hoàn thành
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[var(--color-text-muted)] group-hover:text-[var(--color-primary)] transition-colors">
                    <span className="text-xs font-semibold">Xem Chi Tiết</span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>

                {/* Session stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 p-5 gap-6">
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)] uppercase tracking-widest font-semibold">
                      <TrendingUp className="w-3 h-3" /> Khối Lượng
                    </div>
                    <div className="text-lg font-bold">
                      {totalVolume.toLocaleString()}{' '}
                      <span className="text-xs text-[var(--color-text-muted)] font-normal">
                        kg
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)] uppercase tracking-widest font-semibold">
                      <Timer className="w-3 h-3" /> Thời Gian
                    </div>
                    <div className="text-lg font-bold">
                      {session.end_time ? (
                        <>
                          {minutes}{' '}
                          <span className="text-xs text-[var(--color-text-muted)] font-normal">
                            phút
                          </span>
                        </>
                      ) : (
                        '—'
                      )}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)] uppercase tracking-widest font-semibold">
                      <BarChart3 className="w-3 h-3" /> Bài Tập
                    </div>
                    <div className="text-lg font-bold">
                      {exerciseIds.size}{' '}
                      <span className="text-xs text-[var(--color-text-muted)] font-normal">
                        bài
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)] uppercase tracking-widest font-semibold">
                      <Trophy className="w-3 h-3 text-[var(--color-primary)]" />{' '}
                      Kỷ Lục
                    </div>
                    <div className="text-lg font-bold">
                      {prCount > 0 ? (
                        <span className="text-[var(--color-primary)]">
                          +{prCount} PR
                        </span>
                      ) : (
                        <span className="text-[var(--color-text-muted)]">
                          —
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
