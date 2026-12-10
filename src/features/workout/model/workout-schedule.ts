import { shiftDateKey, toLocalDateKey } from '../../tracker/model/analytics';
import type { WorkoutDay, WorkoutProgram, WorkoutScheduleOverride, WorkoutSession } from '../../tracker/model/types';
import { getLoggedWorkoutSessions, getRotationWorkoutOrder, getScheduledProgramDays, getWorkoutDateWeekday, type WorkoutSchedule } from './workout-plans';

export type WorkoutOccurrence = { day: WorkoutDay; fromDate: string; date: string };
type TrackerSchedule = WorkoutSchedule & { activeSession: WorkoutSession | null };

const occurrenceKey = (dayId: string, date: string) => JSON.stringify([dayId, date]);

export function getWorkoutScheduleOverview(program: WorkoutProgram | undefined, schedule: TrackerSchedule, now = new Date()) {
  if (!program || program.is_archived) return null;
  const { ordered, days } = getScheduledProgramDays(program, schedule);
  const programDayIds = new Set(ordered.map(day => day.id));
  const logged = getLoggedWorkoutSessions(schedule.workoutHistory, schedule.setHistory, schedule.user.id, now)
    .filter(session => programDayIds.has(session.workout_day_id));
  const latest = logged.at(-1);
  const today = toLocalDateKey(now);
  const missed: WorkoutOccurrence[] = [];
  const upcoming: WorkoutOccurrence[] = [];
  const mode = program.schedule_mode ?? 'weekly';
  const rotationDays = mode === 'rotation' ? getRotationWorkoutOrder(ordered, days, latest?.workout_day_id) : [];
  const result = { today, mode, latest, missed, upcoming, rotationDays };
  if (mode === 'rotation' || !days.length) return result;

  const windowStart = shiftDateKey(today, -7);
  const windowEnd = shiftDateKey(today, 6);
  const firstLoggedDay = logged[0] && toLocalDateKey(logged[0].start_time);
  const available = new Map(days.map(day => [day.id, day]));
  const moved = schedule.workoutScheduleOverrides.filter(entry => available.has(entry.workout_day_id));
  const movedSources = new Set(moved.map(entry => occurrenceKey(entry.workout_day_id, entry.from_date)));
  const occurrences: WorkoutOccurrence[] = moved.filter(entry => entry.to_date >= windowStart).map(entry => ({
    day: available.get(entry.workout_day_id)!, fromDate: entry.from_date, date: entry.to_date,
  }));
  const dates = new Set(moved.filter(entry => entry.to_date > windowEnd).map(entry => entry.to_date));
  for (let date = windowStart; date <= windowEnd; date = shiftDateKey(date, 1)) {
    dates.add(date);
  }
  for (const date of dates) {
    const weekday = getWorkoutDateWeekday(date);
    for (const day of days) {
      if (day.day_of_week === weekday && !movedSources.has(occurrenceKey(day.id, date))) {
        occurrences.push({ day, fromDate: date, date });
      }
    }
  }
  // Moved occurrences are listed first on their destination date. One log satisfies one occurrence.
  occurrences.sort((a, b) => a.date.localeCompare(b.date) || Number(a.date === a.fromDate) - Number(b.date === b.fromDate)
    || a.fromDate.localeCompare(b.fromDate));
  const occupied = new Map<string, number>();
  const active = schedule.activeSession;
  for (const session of active?.user_id === schedule.user.id && active.status !== 'COMPLETED' ? [...logged, active] : logged) {
    const key = occurrenceKey(session.workout_day_id, toLocalDateKey(session.start_time));
    occupied.set(key, (occupied.get(key) ?? 0) + 1);
  }
  for (const entry of occurrences) {
    const key = occurrenceKey(entry.day.id, entry.date);
    const count = occupied.get(key) ?? 0;
    if (count) occupied.set(key, count - 1);
    else if (entry.date >= today) upcoming.push(entry);
    else if (entry.fromDate !== entry.date || (firstLoggedDay && entry.date >= firstLoggedDay)) missed.unshift(entry);
  }
  return result;
}

export function previewWorkoutMove(program: WorkoutProgram | undefined, schedule: TrackerSchedule, move: WorkoutScheduleOverride, now = new Date()) {
  const current = getWorkoutScheduleOverview(program, schedule, now);
  if (current?.mode !== 'weekly' || move.to_date < current.today || getWorkoutDateWeekday(move.to_date) === undefined
    || move.to_date === move.from_date) return null;
  const sameSource = (entry: WorkoutScheduleOverride) =>
    entry.workout_day_id === move.workout_day_id && entry.from_date === move.from_date;
  const missed = current.missed.find(entry => entry.day.id === move.workout_day_id && entry.fromDate === move.from_date);
  if (!missed) return null;
  const preview = getWorkoutScheduleOverview(program, {
    ...schedule, workoutScheduleOverrides: [...schedule.workoutScheduleOverrides.filter(entry => !sameSource(entry)), move],
  }, now);
  // An earlier log at the destination must not be mistaken for the workout being moved.
  return preview?.upcoming.some(entry => entry.day.id === move.workout_day_id && entry.fromDate === move.from_date)
    ? preview : null;
}
