import { toLocalDateKey } from '../../tracker/model/analytics';
import type { Exercise, User, WorkoutDay, WorkoutExercise, WorkoutProgram, WorkoutScheduleOverride, WorkoutSession, WorkoutSet } from '../../tracker/model/types';

export const WORKOUT_WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];

function getSessionSubstitution(session: WorkoutSession, slotId: string) {
  const substitutions = session.exercise_substitutions;
  return substitutions && Object.hasOwn(substitutions, slotId) ? substitutions[slotId] : undefined;
}

export function getSessionExerciseId(session: WorkoutSession, slot: Pick<WorkoutExercise, 'id' | 'exercise_id'>) {
  return getSessionSubstitution(session, slot.id) ?? slot.exercise_id;
}

export function getWorkoutSetExerciseId(set: WorkoutSet, session: WorkoutSession, originalExerciseId?: string) {
  return set.exercise_id ?? getSessionSubstitution(session, set.workout_exercise_id) ?? originalExerciseId;
}

export function getWorkoutFallbackExercise<T extends Pick<Exercise, 'id' | 'is_active'>>(
  slot: Pick<WorkoutExercise, 'exercise_id' | 'fallback_exercise_id'>, exercises: readonly T[],
) {
  const fallbackId = slot.fallback_exercise_id;
  if (fallbackId === undefined || fallbackId === slot.exercise_id) return undefined;
  return exercises.find(exercise => exercise.id === fallbackId && exercise.is_active !== false);
}

export function getActiveWorkoutProgram(programs: WorkoutProgram[], activeProgramId: string | null) {
  return programs.find(program => !program.is_archived && program.id === activeProgramId)
    ?? programs.find(program => !program.is_archived);
}

export function getProgramDays(days: WorkoutDay[], programId: string | undefined, includeArchived = false) {
  return days.filter(day => day.program_id === programId && (includeArchived || day.is_active !== false))
    .map((day, index) => ({ day, order: day.order_index ?? index }))
    .sort((a, b) => a.order - b.order)
    .map(({ day }) => day);
}

export function shouldArchiveWorkoutProgram(program: WorkoutProgram, days: WorkoutDay[], history: WorkoutSession[],
  activeSession: WorkoutSession | null) {
  if (program.is_system) return true;
  const dayIds = new Set(getProgramDays(days, program.id, true).map(day => day.id));
  return history.some(session => dayIds.has(session.workout_day_id))
    || (activeSession !== null && dayIds.has(activeSession.workout_day_id));
}

export function getWorkoutDateWeekday(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const parsed = new Date(date + 'T00:00:00Z');
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? parsed.getUTCDay() : undefined;
}

export type WorkoutSchedule = {
  workoutDays: WorkoutDay[];
  workoutExercises: WorkoutExercise[];
  workoutScheduleOverrides: WorkoutScheduleOverride[];
  workoutHistory: WorkoutSession[];
  setHistory: WorkoutSet[];
  user: Pick<User, 'id'>;
};

export function getLoggedWorkoutSessions(history: WorkoutSession[], sets: WorkoutSet[], owner: string, now: Date) {
  const loggedSessions = new Set(sets.filter(set => set.status === 'COMPLETED').map(set => set.session_id));
  return history.filter(session => session.status === 'COMPLETED' && session.user_id === owner
    && loggedSessions.has(session.id) && Date.parse(session.start_time) <= now.getTime())
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));
}

export function getRotationWorkoutOrder(ordered: WorkoutDay[], available: WorkoutDay[], lastDayId?: string) {
  const lastIndex = ordered.findIndex(day => day.id === lastDayId);
  const activeIds = new Set(available.map(day => day.id));
  return ordered.slice(lastIndex + 1).concat(ordered.slice(0, lastIndex + 1))
    .filter(day => activeIds.has(day.id));
}

export function getScheduledProgramDays(program: WorkoutProgram, schedule: WorkoutSchedule) {
  const ordered = getProgramDays(schedule.workoutDays, program.id, true);
  const withExercises = new Set(schedule.workoutExercises.filter(exercise => exercise.is_active !== false)
    .map(exercise => exercise.workout_day_id));
  return { ordered, days: ordered.filter(day => day.is_active !== false && withExercises.has(day.id)) };
}

export function getSuggestedWorkoutDays(program: WorkoutProgram | undefined, schedule: WorkoutSchedule, now = new Date()) {
  if (!program || program.is_archived) return [];
  const { ordered, days } = getScheduledProgramDays(program, schedule);
  if (days.length === 0) return [];

  if (program.schedule_mode === 'rotation') {
    const programDayIds = new Set(ordered.map(day => day.id));
    const latest = getLoggedWorkoutSessions(schedule.workoutHistory, schedule.setHistory, schedule.user.id, now)
      .filter(session => programDayIds.has(session.workout_day_id)).at(-1);
    return getRotationWorkoutOrder(ordered, days, latest?.workout_day_id).slice(0, 1);
  }

  const today = toLocalDateKey(now);
  const weekday = getWorkoutDateWeekday(today);
  const movedToToday = new Set(schedule.workoutScheduleOverrides.filter(entry => entry.to_date === today).map(entry => entry.workout_day_id));
  const movedFromToday = new Set(schedule.workoutScheduleOverrides.filter(entry => entry.from_date === today).map(entry => entry.workout_day_id));
  return [
    ...days.filter(day => movedToToday.has(day.id)),
    ...days.filter(day => day.day_of_week === weekday && !movedFromToday.has(day.id) && !movedToToday.has(day.id)),
  ];
}
