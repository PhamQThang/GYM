import {
  CheckCircle2,
  CloudUpload,
  TrendingUp,
  Dumbbell,
  History,
  ArrowRight
} from 'lucide-react';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import { derivePRsInSession, e1RM } from '../../tracker/model/analytics';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../../shared/routing/navigation';
import type { WorkoutSession, WorkoutSet } from '../../tracker/model/types';
import type { TrackerSyncStatus } from '../../tracker/model/tracker-sync';
import { getWorkoutAdherence } from '../model/workout-adherence';

interface WorkoutSummaryProps {
  session: WorkoutSession;
  syncStatus: TrackerSyncStatus;
}

export default function WorkoutSummary({
  session,
  syncStatus
}: WorkoutSummaryProps) {
  const setHistory = useTrackerStore((s) => s.setHistory);
  const workoutExercises = useTrackerStore((s) => s.workoutExercises);
  const exercises = useTrackerStore((s) => s.exercises);
  const navigate = useNavigate();

  const isSynced = syncStatus === 'saved';
  const StatusIcon = isSynced ? CheckCircle2 : CloudUpload;
  const completedSets = setHistory.filter(
    (s) => s.session_id === session.id && s.status === 'COMPLETED'
  );

  // Calculate stats
  const startTime = new Date(session.start_time).getTime();
  const endTime = new Date(session.end_time ?? session.start_time).getTime();
  const durationMs = endTime - startTime;
  const durationMinutes = Math.floor(durationMs / 60000);

  const prSetIds = derivePRsInSession(
    completedSets,
    setHistory,
    workoutExercises
  );
  const prCount = prSetIds.size;
  const adherence = getWorkoutAdherence(session, completedSets);

  // Exercise Breakdown
  const weGroup = new Map<string, WorkoutSet[]>();
  for (const s of completedSets) {
    if (!weGroup.has(s.workout_exercise_id))
      weGroup.set(s.workout_exercise_id, []);
    weGroup.get(s.workout_exercise_id)!.push(s);
  }

  const breakdowns = [];
  for (const [weId, sets] of weGroup.entries()) {
    const we = workoutExercises.find((w) => w.id === weId);
    if (!we) continue;
    const ex = exercises.find(
      (e) => e.id === (sets[0]?.exercise_id ?? we.exercise_id)
    );
    const originalName =
      ex && ex.id !== we.exercise_id
        ? exercises.find((e) => e.id === we.exercise_id)?.name
        : undefined;
    let vol = 0;
    let bestSet: WorkoutSet | null = null;
    let maxE1rm = 0;
    let isPR = false;

    for (const s of sets) {
      vol += s.weight * s.reps;
      const e1 = e1RM(s.weight, s.reps);
      if (e1 >= maxE1rm) {
        maxE1rm = e1;
        bestSet = s;
      }
      if (prSetIds.has(s.id)) {
        isPR = true;
      }
    }

    breakdowns.push({
      id: weId,
      exerciseName: ex?.name ?? 'Bài tập',
      originalName,
      completedSets: sets.length,
      plannedSets: session.planned_set_counts?.[weId] ?? we.planned_sets,
      totalVolume: Math.round(vol),
      bestSet,
      isPR
    });
  }

  return (
    <div className="space-y-6 pb-20 animate-in fade-in zoom-in duration-500 relative">
      <div className="bg-[var(--color-panel-bg)] rounded-3xl p-8 border border-[var(--color-border)] shadow-2xl flex flex-col items-center justify-center text-center mt-6">
        <div
          className={`w-20 h-20 rounded-full flex items-center justify-center mb-6 border-4 ${isSynced ? 'bg-[var(--color-primary)]/20 border-[var(--color-primary)]/30 text-[var(--color-primary)]' : 'bg-yellow-500/20 border-yellow-500/30 text-yellow-500'}`}
        >
          <StatusIcon className="w-10 h-10" />
        </div>
        <h2 className="text-4xl font-bold mb-2">Tổng kết buổi tập</h2>
        {session.workout_day_name && (
          <p className="mb-2 font-semibold">{session.workout_day_name}</p>
        )}
        <p className="text-[var(--color-text-muted)] text-lg" role="status">
          {isSynced
            ? 'Buổi tập đã đồng bộ lên Supabase.'
            : 'Xem trạng thái đồng bộ ở đầu trang.'}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6">
        <div className="bg-[var(--color-app-bg)] rounded-2xl p-6 border border-[var(--color-border)] flex flex-col items-center justify-center text-center">
          <TrendingUp className="w-6 h-6 text-[var(--color-primary)] mb-4" />
          <div className="text-3xl font-bold">
            {session.total_volume.toLocaleString()}
          </div>
          <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-widest font-semibold mt-1">
            Tổng Khối Lượng (KG)
          </div>
        </div>
        <div className="bg-[var(--color-app-bg)] rounded-2xl p-6 border border-[var(--color-border)] flex flex-col items-center justify-center text-center">
          <History className="w-6 h-6 text-blue-400 mb-4" />
          <div className="text-3xl font-bold">{durationMinutes}</div>
          <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-widest font-semibold mt-1">
            Thời Gian (Phút)
          </div>
        </div>
        <div className="bg-[var(--color-app-bg)] rounded-2xl p-6 border border-[var(--color-border)] flex flex-col items-center justify-center text-center">
          <Dumbbell className="w-6 h-6 text-orange-400 mb-4" />
          <div className="text-3xl font-bold">
            {prCount > 0 ? `+${prCount}` : '—'}
          </div>
          <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-widest font-semibold mt-1">
            Kỷ Lục Cá Nhân
          </div>
        </div>
        <div className="bg-[var(--color-app-bg)] rounded-2xl p-6 border border-[var(--color-border)] flex flex-col items-center justify-center text-center">
          <CheckCircle2 className="w-6 h-6 text-emerald-400 mb-4" />
          <div className="text-3xl font-bold">
            {adherence ? `${adherence.percent}%` : '—'}
          </div>
          <div className="text-xs text-[var(--color-text-muted)] mt-1">
            {adherence
              ? `${adherence.completed}/${adherence.planned} hiệp theo kế hoạch`
              : 'Hiệp theo kế hoạch'}
          </div>
        </div>
      </div>

      <div className="bg-[var(--color-panel-bg)] rounded-3xl p-6 border border-[var(--color-border)] max-w-4xl mx-auto">
        <h3 className="text-xl font-bold mb-4 px-2">Chi Tiết Bài Tập</h3>
        <div className="space-y-3">
          {breakdowns.length === 0 && (
            <p className="text-[var(--color-text-muted)] text-sm px-2">
              Không có bài tập nào.
            </p>
          )}
          {breakdowns.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-app-bg)] p-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-lg font-semibold">
                  <span className="min-w-0 break-words">{b.exerciseName}</span>
                  {b.isPR && (
                    <span className="bg-orange-500/20 text-orange-400 text-xs uppercase font-bold px-2 py-0.5 rounded-full border border-orange-500/30">
                      PR
                    </span>
                  )}
                </div>
                {b.originalName && (
                  <p className="break-words text-xs text-[var(--color-text-muted)]">
                    Thay cho {b.originalName}
                  </p>
                )}
                <div className="text-sm text-[var(--color-text-muted)] mt-1">
                  {b.completedSets} / {b.plannedSets} Hiệp •{' '}
                  {b.totalVolume.toLocaleString()} kg
                </div>
              </div>
              <div className="text-right flex flex-col items-end">
                <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-widest font-semibold mb-1">
                  Hiệp Tốt Nhất
                </div>
                <div className="font-mono bg-[var(--color-panel-bg)] px-3 py-1 rounded-lg border border-[var(--color-border)]">
                  {b.bestSet
                    ? `${b.bestSet.weight}kg × ${b.bestSet.reps}`
                    : '—'}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 justify-center mt-8 max-w-md mx-auto">
        <button
          onClick={() => navigate(ROUTES.overview)}
          className="flex-1 flex items-center justify-center gap-2 bg-app-bg text-text-main hover:bg-card-hover px-6 py-4 rounded-xl font-bold transition-all border border-[var(--color-border)]"
        >
          Tổng Quan
        </button>
        <button
          onClick={() => navigate(ROUTES.history)}
          className="flex-[2] flex items-center justify-center gap-2 bg-primary text-on-primary hover:bg-primary-dark px-8 py-4 rounded-xl font-bold transition-colors shadow-lg"
        >
          Xem Lịch Sử <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
