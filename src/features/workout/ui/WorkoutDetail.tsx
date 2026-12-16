import {
  ArrowLeft,
  Dumbbell,
  Timer,
  TrendingUp,
  Trophy,
  Check,
  History
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { WorkoutSet, WorkoutHistoryData } from '../../tracker/model/types';
import type { WorkoutHistoryEntry } from '../../history/model/workout-history';
import {
  durationMinutes,
  formatVietnamDate,
  derivePRsInSession
} from '../../tracker/model/analytics';
import { Card } from '../../../shared/ui/Card';
import { ROUTES } from '../../../shared/routing/navigation';
import { getWorkoutAdherence } from '../model/workout-adherence';

interface WorkoutDetailProps extends Omit<
  WorkoutHistoryData,
  'workoutHistory'
> {
  entry: WorkoutHistoryEntry;
  onBack: () => void;
}

export default function WorkoutDetail({
  entry,
  setHistory,
  workoutDays,
  workoutExercises,
  exercises,
  onBack
}: WorkoutDetailProps) {
  const { session, completedSets: sessionSets, dateKey, totalVolume } = entry;
  const day = workoutDays.find((d) => d.id === session.workout_day_id);
  const minutes = durationMinutes(session.start_time, session.end_time);
  const prIds = derivePRsInSession(sessionSets, setHistory, workoutExercises);
  const prCount = prIds.size;
  const adherence = getWorkoutAdherence(session, sessionSets);

  // Group sets by workout_exercise_id
  const exerciseGroups = new Map<string, WorkoutSet[]>();
  for (const set of sessionSets) {
    const existing = exerciseGroups.get(set.workout_exercise_id) ?? [];
    existing.push(set);
    exerciseGroups.set(set.workout_exercise_id, existing);
  }

  // Sort groups by set_number of first set
  const sortedGroups = Array.from(exerciseGroups.entries()).sort(
    (a, b) => (a[1][0]?.set_number ?? 0) - (b[1][0]?.set_number ?? 0)
  );

  return (
    <div className="space-y-6 pb-12 animate-in fade-in duration-500">
      {/* Back button + header */}
      <div>
        <button
          onClick={onBack}
          className="flex items-center gap-2 text-sm text-[var(--color-text-muted)] hover:text-text-main transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Quay Lại Lịch Sử
        </button>

        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[var(--color-primary)] mb-2">
          <History className="w-4 h-4" />
          <span>
            Chi tiết buổi tập •{' '}
            {session.status === 'COMPLETED' ? 'Chỉ xem' : 'Chưa hoàn thành'}
          </span>
        </div>
        <h2 className="text-3xl font-bold mb-1">
          {session.workout_day_name ?? day?.name ?? 'Buổi Tập'}
        </h2>
        <time
          dateTime={dateKey}
          className="block text-sm text-[var(--color-text-muted)]"
        >
          {formatVietnamDate(dateKey)}
        </time>
        {session.note && (
          <p className="mt-3 whitespace-pre-wrap break-words">{session.note}</p>
        )}
        {session.status !== 'COMPLETED' && (
          <Link
            to={ROUTES.workout}
            className="mt-4 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 py-2 font-semibold text-on-primary"
          >
            {session.status === 'REVIEWING'
              ? 'Xem lại buổi tập'
              : 'Tiếp tục buổi tập'}
          </Link>
        )}
      </div>

      {/* Top stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          {
            icon: TrendingUp,
            label: 'Tổng Khối Lượng',
            value: totalVolume.toLocaleString(),
            unit: 'kg',
            color: 'text-[var(--color-primary)]'
          },
          {
            icon: Timer,
            label: 'Thời Gian',
            value: session.end_time ? `${minutes}` : '—',
            unit: session.end_time ? 'phút' : '',
            color: 'text-blue-400'
          },
          {
            icon: Dumbbell,
            label: 'Số Hiệp',
            value: `${sessionSets.length}`,
            unit: 'hiệp',
            color: 'text-orange-400'
          },
          {
            icon: Trophy,
            label: 'Kỷ Lục',
            value: prCount > 0 ? `+${prCount}` : '—',
            unit: prCount > 0 ? 'PR' : '',
            color: 'text-[var(--color-primary)]'
          }
        ].map(({ icon: Icon, label, value, unit, color }) => (
          <Card
            key={label}
            className="flex flex-col items-center justify-center text-center py-6"
          >
            <Icon className={`w-6 h-6 mb-3 ${color}`} />
            <div className={`text-2xl font-bold ${color}`}>
              {value}{' '}
              <span className="text-xs text-[var(--color-text-muted)] font-normal">
                {unit}
              </span>
            </div>
            <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-widest font-semibold mt-1">
              {label}
            </div>
          </Card>
        ))}
      </div>

      {adherence && (
        <p className="text-sm text-[var(--color-text-muted)]">
          {adherence.completed}/{adherence.planned} hiệp theo kế hoạch ·{' '}
          {adherence.percent}%
        </p>
      )}

      {/* Exercise breakdown */}
      {sortedGroups.length === 0 && (
        <Card className="text-center py-12 text-[var(--color-text-muted)]">
          Không có hiệp tập nào được hoàn thành trong buổi này.
        </Card>
      )}

      <div className="space-y-4">
        {sortedGroups.map(([weId, sets], index) => {
          const we = workoutExercises.find((w) => w.id === weId);
          const ex = exercises.find(
            (e) => e.id === (sets[0]?.exercise_id ?? we?.exercise_id)
          );
          const originalName =
            ex && we && ex.id !== we.exercise_id
              ? exercises.find((e) => e.id === we.exercise_id)?.name
              : undefined;
          const exerciseName = ex?.name ?? 'Bài Tập';
          const muscleGroup = ex?.primary_muscle ?? '';
          const groupVolume = sets.reduce(
            (acc, s) => acc + s.weight * s.reps,
            0
          );

          return (
            <div
              key={weId}
              className="bg-[var(--color-panel-bg)] border border-[var(--color-border)] rounded-2xl overflow-hidden"
            >
              {/* Exercise header */}
              <div className="flex items-center justify-between gap-3 p-5 bg-[var(--color-card-bg)] border-b border-[var(--color-border)]">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="w-10 h-10 shrink-0 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-xs font-bold text-blue-400">
                    {index + 1}
                  </div>
                  <div className="min-w-0 break-words">
                    <h4 className="font-bold text-base">{exerciseName}</h4>
                    {originalName && (
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Thay cho {originalName}
                      </p>
                    )}
                    <p className="text-xs text-[var(--color-text-muted)] uppercase tracking-widest mt-0.5">
                      {muscleGroup}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-xs font-bold text-[var(--color-primary)]">
                    {groupVolume.toLocaleString()} kg
                  </div>
                  <div className="text-[10px] text-[var(--color-text-muted)]">
                    {sets.length} hiệp
                  </div>
                </div>
              </div>

              {/* Sets table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[400px]">
                  <thead>
                    <tr className="text-xs text-[var(--color-text-muted)] uppercase tracking-widest border-b border-[var(--color-border)]">
                      <th className="py-3 px-5 font-semibold">HIỆP</th>
                      <th className="py-3 px-5 font-semibold text-center">
                        TẢI (KG)
                      </th>
                      <th className="py-3 px-5 font-semibold text-center">
                        SỐ LẦN
                      </th>
                      <th className="py-3 px-5 font-semibold text-center">
                        KHỐI LƯỢNG
                      </th>
                      <th className="py-3 px-5 font-semibold text-center">
                        TRẠNG THÁI
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sets
                      .sort((a, b) => a.set_number - b.set_number)
                      .map((set) => (
                        <tr
                          key={set.id}
                          className="border-b border-[var(--color-border)]/40 last:border-0 hover:bg-[var(--color-card-bg)]/50 transition-colors"
                        >
                          <td className="py-3 px-5 text-sm font-semibold">
                            Hiệp {set.set_number}
                          </td>
                          <td className="py-3 px-5 text-center text-sm font-bold">
                            {set.weight}
                          </td>
                          <td className="py-3 px-5 text-center text-sm font-bold text-blue-400">
                            {set.reps}
                          </td>
                          <td className="py-3 px-5 text-center text-sm text-[var(--color-text-muted)]">
                            {(set.weight * set.reps).toLocaleString()} kg
                          </td>
                          <td className="py-3 px-5 text-center">
                            {prIds.has(set.id) ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--color-primary)] bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/30 px-2 py-0.5 rounded">
                                <Trophy className="w-3 h-3" /> PR
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-400 bg-emerald-400/10 border border-emerald-400/30 px-2 py-0.5 rounded">
                                <Check className="w-3 h-3" /> Xong
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
