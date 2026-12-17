import { Dumbbell, Plus } from 'lucide-react';
import { useTrackerStore } from '../../tracker/model/tracker-store';
import { WorkoutExercise, Exercise } from '../../tracker/model/types';
import SetRow from './SetRow';
import ExercisePicker from './ExercisePicker';
import { useEffect, useMemo, useState } from 'react';
import { derivePRsInSession } from '../../tracker/model/analytics';
import { getWorkoutFallbackExercise } from '../model/workout-plans';
import { getProgressionSuggestion } from '../model/workout-progression';
import {
  findLastSessionSets,
  formatSetPerformance,
  getBestRepsByWeight
} from '../model/workout-rep-history';

interface ExerciseCardProps {
  workoutExercise: WorkoutExercise;
  exercise: Exercise;
}

export default function ExerciseCard({
  workoutExercise,
  exercise
}: ExerciseCardProps) {
  const activeSets = useTrackerStore((s) => s.activeSets);
  const activeSession = useTrackerStore((s) => s.activeSession);
  const addSet = useTrackerStore((s) => s.addSet);
  const loadPlannedSets = useTrackerStore((s) => s.loadPlannedSets);
  const applyProgressionSuggestion = useTrackerStore(
    (s) => s.applyProgressionSuggestion
  );
  const workoutHistory = useTrackerStore((s) => s.workoutHistory);
  const owner = useTrackerStore((s) => s.user.id);
  const setHistory = useTrackerStore((s) => s.setHistory);
  const workoutExercises = useTrackerStore((s) => s.workoutExercises);
  const exercises = useTrackerStore((s) => s.exercises);
  const substitute = useTrackerStore((s) => s.substituteWorkoutExercise);
  const [inputRevision, setInputRevision] = useState(0);
  const [showExercisePicker, setShowExercisePicker] = useState(false);

  const lastSessionSets = useMemo(
    () =>
      findLastSessionSets(
        exercise.id,
        owner,
        workoutHistory,
        setHistory,
        workoutExercises,
        workoutExercise.id
      ),
    [
      exercise.id,
      owner,
      workoutHistory,
      setHistory,
      workoutExercises,
      workoutExercise.id
    ]
  );
  const bestRepsByWeight = useMemo(
    () =>
      getBestRepsByWeight(
        exercise.id,
        owner,
        workoutHistory,
        setHistory,
        workoutExercises
      ),
    [exercise.id, owner, workoutHistory, setHistory, workoutExercises]
  );

  const prIds = useMemo(
    () => derivePRsInSession(activeSets, setHistory, workoutExercises),
    [activeSets, setHistory, workoutExercises]
  );
  const suggestion = useMemo(
    () =>
      getProgressionSuggestion(workoutExercise, {
        activeSession,
        activeSets,
        workoutHistory,
        setHistory
      }),
    [workoutExercise, activeSession, activeSets, workoutHistory, setHistory]
  );

  useEffect(() => {
    // Automatically load planned sets when this exercise card is mounted
    loadPlannedSets(workoutExercise);
  }, [workoutExercise, loadPlannedSets]);

  const exerciseSets = activeSets.filter(
    (s) => s.workout_exercise_id === workoutExercise.id
  );
  const canSubstitute =
    activeSession?.status === 'IN_PROGRESS' &&
    !exerciseSets.some((set) => set.status === 'COMPLETED');
  const original =
    exercise.id !== workoutExercise.exercise_id
      ? exercises.find((entry) => entry.id === workoutExercise.exercise_id)
      : undefined;
  const fallback = canSubstitute
    ? getWorkoutFallbackExercise(workoutExercise, exercises)
    : undefined;

  return (
    <div className="mt-2 rounded-2xl border border-[var(--color-border)] bg-[var(--color-panel-bg)] p-3 shadow-xl sm:mt-6 sm:p-6">
      {/* Exercise Header */}
      <div className="mb-2 flex flex-col justify-between gap-2 sm:mb-6 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-500/10 sm:size-12">
            <Dumbbell className="size-5 text-blue-400 sm:size-6" />
          </div>
          <div className="min-w-0 break-words">
            <h3 className="text-base font-bold sm:text-xl">{exercise.name}</h3>
            {original && (
              <p className="text-xs text-[var(--color-text-muted)]">
                Thay cho {original.name}
              </p>
            )}
            <p className="text-xs text-[var(--color-text-muted)] font-medium mt-1 uppercase tracking-wider">
              {exercise.type} • {exercise.primary_muscle}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-[var(--color-app-bg)] border border-[var(--color-border)] px-3 py-1.5 rounded-lg text-xs font-semibold">
            Mục Tiêu: {workoutExercise.rep_range_min}-
            {workoutExercise.rep_range_max} Reps
          </div>
          <div className="bg-[var(--color-app-bg)] border border-[var(--color-border)] px-3 py-1.5 rounded-lg text-xs font-semibold text-blue-400">
            Nghỉ {workoutExercise.rest_seconds}s
          </div>
          {canSubstitute && (
            <>
              <button
                type="button"
                aria-label={`Đổi bài ${exercise.name}`}
                className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold"
                onClick={() => setShowExercisePicker(true)}
              >
                Đổi bài
              </button>
              {original && (
                <button
                  type="button"
                  className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold"
                  onClick={() => substitute(workoutExercise.id, original.id)}
                >
                  Về bài gốc
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {lastSessionSets.length > 0 && (
        <p className="mb-3 text-sm font-medium leading-6 tabular-nums">
          <span className="mr-2 block text-xs font-semibold text-[var(--color-text-muted)] sm:inline">
            Lần tập trước
          </span>
          {lastSessionSets.map((set, index) => (
            <span key={set.id} className="inline-block whitespace-pre">
              {index > 0 && ' · '}
              {formatSetPerformance(set)}
            </span>
          ))}
        </p>
      )}

      {fallback && fallback.id !== exercise.id && (
        <button
          type="button"
          onClick={() => substitute(workoutExercise.id, fallback.id)}
          className="mb-2 min-h-10 w-full break-words rounded-xl border border-[var(--color-primary)]/40 bg-[var(--color-primary)]/10 px-3 py-2 text-left text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20 sm:mb-5 sm:w-auto sm:max-w-full sm:px-4 sm:py-3"
        >
          Máy bận? Đổi sang {fallback.name}
        </button>
      )}

      {showExercisePicker && canSubstitute && (
        <ExercisePicker
          title="Chọn bài thay thế"
          exercises={exercises.filter((entry) => entry.id !== exercise.id)}
          onSelect={(id) => substitute(workoutExercise.id, id)}
          onClose={() => setShowExercisePicker(false)}
        />
      )}

      {suggestion && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-app-bg)] p-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold">
              Gợi ý {suggestion.weight.toLocaleString('vi-VN')} kg ×{' '}
              {suggestion.sets.map((set) => set.reps).join('/')} rep
            </p>
            <p className="text-xs text-[var(--color-text-muted)]">
              {suggestion.increaseWeight
                ? 'Buổi trước đã đạt mức rep tối đa ở mọi hiệp.'
                : 'Giữ tạ và tăng 1 rep ở những hiệp còn dưới mức tối đa.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              applyProgressionSuggestion(workoutExercise.id);
              setInputRevision((revision) => revision + 1);
            }}
            className="min-h-10 rounded-lg bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-on-primary"
          >
            Áp dụng gợi ý
          </button>
        </div>
      )}

      {/* Set Grid Header */}
      <div className="mb-2 hidden items-center gap-4 px-4 md:grid md:grid-cols-[1fr_2fr_1fr_0.5fr]">
        <div className="text-xs text-[var(--color-text-muted)] font-bold uppercase tracking-widest pl-1">
          Hiệp / Lịch Sử
        </div>
        <div className="text-xs text-[var(--color-text-muted)] font-bold uppercase tracking-widest text-center">
          Tải & Số Lần
        </div>
        <div
          className="text-xs text-[var(--color-text-muted)] font-bold uppercase tracking-widest text-right md:text-center pr-2 md:pr-0 cursor-default"
          title="Status"
        >
          Đã Xong
        </div>
        <div className="text-xs text-[var(--color-text-muted)] font-bold uppercase tracking-widest hidden md:block pl-5">
          Thao Tác
        </div>
      </div>

      {/* Sets */}
      <div className="flex flex-col gap-2">
        {exerciseSets.map((set) => {
          const prevForThisSet =
            lastSessionSets.find((s) => s.set_number === set.set_number) ||
            null;
          const isPrTarget = prIds.has(set.id);
          const key = set.is_extra ? set.id : `${set.id}:${inputRevision}`;
          return (
            <SetRow
              key={key}
              workoutSet={set}
              prevPerf={prevForThisSet}
              bestRepsByWeight={bestRepsByWeight}
              isPr={isPrTarget}
            />
          );
        })}
      </div>

      {/* Add Set Button */}
      <button
        onClick={() => addSet(workoutExercise.id)}
        className="w-full mt-4 py-3 rounded-xl border border-dashed border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-text-main hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 transition-colors flex items-center justify-center gap-2 text-sm font-semibold"
      >
        <Plus className="w-4 h-4" /> Thêm Hiệp
      </button>
    </div>
  );
}
