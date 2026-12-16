import { shiftDateKey, toLocalDateKey } from '../../tracker/model/analytics';
import type {
  WorkoutDay,
  WorkoutProgram,
  WorkoutScheduleOverride,
  WorkoutSession
} from '../../tracker/model/types';
import {
  getLoggedWorkoutSessions,
  getRotationWorkoutOrder,
  getScheduledProgramDays,
  getWorkoutDateWeekday,
  type WorkoutSchedule
} from './workout-plans';

export type WorkoutOccurrence = {
  day: WorkoutDay;
  fromDate: string;
  date: string;
};
type TrackerSchedule = WorkoutSchedule & {
  activeSession: WorkoutSession | null;
};

const occurrenceKey = (dayId: string, date: string) =>
  JSON.stringify([dayId, date]);

function weeklyOccurrences(
  days: WorkoutDay[],
  moves: WorkoutScheduleOverride[],
  dates: Set<string>
) {
  const available = new Map(days.map((day) => [day.id, day]));
  const moved = moves.filter((entry) => available.has(entry.workout_day_id));
  const movedSources = new Set(
    moved.map((entry) => occurrenceKey(entry.workout_day_id, entry.from_date))
  );
  const occurrences: WorkoutOccurrence[] = moved
    .filter((entry) => dates.has(entry.to_date))
    .map((entry) => ({
      day: available.get(entry.workout_day_id)!,
      fromDate: entry.from_date,
      date: entry.to_date
    }));
  for (const date of dates) {
    const weekday = getWorkoutDateWeekday(date);
    for (const day of days) {
      if (
        day.day_of_week === weekday &&
        (!day.schedule_from_date || date >= day.schedule_from_date) &&
        !movedSources.has(occurrenceKey(day.id, date))
      ) {
        occurrences.push({ day, fromDate: date, date });
      }
    }
  }
  // Moved occurrences are listed first on their destination date. One log satisfies one occurrence.
  return occurrences.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      Number(a.date === a.fromDate) - Number(b.date === b.fromDate) ||
      a.fromDate.localeCompare(b.fromDate)
  );
}

function unfulfilled(
  occurrences: WorkoutOccurrence[],
  logged: WorkoutSession[],
  schedule: TrackerSchedule
) {
  const occupied = new Map<string, number>();
  const active = schedule.activeSession;
  for (const session of active?.user_id === schedule.user.id &&
  active.status !== 'COMPLETED'
    ? [...logged, active]
    : logged) {
    const key = occurrenceKey(
      session.workout_day_id,
      toLocalDateKey(session.start_time)
    );
    occupied.set(key, (occupied.get(key) ?? 0) + 1);
  }
  return occurrences.filter((entry) => {
    const key = occurrenceKey(entry.day.id, entry.date);
    const count = occupied.get(key) ?? 0;
    if (!count) return true;
    occupied.set(key, count - 1);
    return false;
  });
}

export function getWorkoutScheduleOverview(
  program: WorkoutProgram | undefined,
  schedule: TrackerSchedule,
  now = new Date()
) {
  if (!program || program.is_archived) return null;
  const { ordered, days } = getScheduledProgramDays(program, schedule);
  const programDayIds = new Set(ordered.map((day) => day.id));
  const logged = getLoggedWorkoutSessions(
    schedule.workoutHistory,
    schedule.setHistory,
    schedule.user.id,
    now
  ).filter((session) => programDayIds.has(session.workout_day_id));
  const latest = logged.at(-1);
  const today = toLocalDateKey(now);
  const missed: WorkoutOccurrence[] = [];
  const upcoming: WorkoutOccurrence[] = [];
  const mode = program.schedule_mode ?? 'weekly';
  const rotationDays =
    mode === 'rotation'
      ? getRotationWorkoutOrder(ordered, days, latest?.workout_day_id)
      : [];
  const result = { today, mode, latest, missed, upcoming, rotationDays };
  if (mode === 'rotation' || !days.length) return result;

  const windowStart = shiftDateKey(today, -7);
  const windowEnd = shiftDateKey(today, 6);
  const firstLoggedDay = logged[0] && toLocalDateKey(logged[0].start_time);
  const scheduledDayIds = new Set(days.map((day) => day.id));
  const dates = new Set(
    schedule.workoutScheduleOverrides
      .filter(
        (entry) =>
          entry.to_date > windowEnd && scheduledDayIds.has(entry.workout_day_id)
      )
      .map((entry) => entry.to_date)
  );
  for (
    let date = windowStart;
    date <= windowEnd;
    date = shiftDateKey(date, 1)
  ) {
    dates.add(date);
  }
  const pending = unfulfilled(
    weeklyOccurrences(days, schedule.workoutScheduleOverrides, dates),
    logged,
    schedule
  );
  for (const entry of pending) {
    const effectiveFrom = entry.day.schedule_from_date ?? firstLoggedDay;
    if (entry.date >= today) upcoming.push(entry);
    else if (
      entry.fromDate !== entry.date ||
      (effectiveFrom && entry.date >= effectiveFrom)
    )
      missed.unshift(entry);
  }
  return result;
}

export function getSuggestedWorkoutDays(
  program: WorkoutProgram | undefined,
  schedule: TrackerSchedule,
  now = new Date()
) {
  const overview = getWorkoutScheduleOverview(program, schedule, now);
  if (!overview) return [];
  if (overview.mode === 'rotation') return overview.rotationDays.slice(0, 1);
  return [
    ...new Map(
      overview.upcoming
        .filter((entry) => entry.date === overview.today)
        .map((entry) => [entry.day.id, entry.day])
    ).values()
  ];
}

function unfulfilledOnDate(
  schedule: TrackerSchedule,
  day: WorkoutDay,
  date: string,
  now: Date,
  moves = schedule.workoutScheduleOverrides
) {
  const history = schedule.workoutHistory.filter(
    (session) => session.workout_day_id === day.id
  );
  const logged = getLoggedWorkoutSessions(
    history,
    schedule.setHistory,
    schedule.user.id,
    now
  );
  return unfulfilled(
    weeklyOccurrences([day], moves, new Set([date])),
    logged,
    schedule
  );
}

export function getWorkoutMoveOverrides(
  program: WorkoutProgram | undefined,
  schedule: TrackerSchedule,
  move: WorkoutScheduleOverride,
  now = new Date()
) {
  const day = schedule.workoutDays.find(
    (entry) =>
      entry.id === move.workout_day_id &&
      entry.program_id === program?.id &&
      entry.is_active !== false
  );
  if (
    !day ||
    !program ||
    program.is_archived ||
    program.schedule_mode === 'rotation' ||
    move.to_date < toLocalDateKey(now) ||
    getWorkoutDateWeekday(move.to_date) === undefined ||
    move.from_date === move.to_date
  )
    return null;

  const sameOrigin = (entry: WorkoutScheduleOverride) =>
    entry.workout_day_id === move.workout_day_id &&
    entry.from_date === move.from_date;
  const previous = schedule.workoutScheduleOverrides.find(sameOrigin);
  const sourceDate = previous?.to_date ?? move.from_date;
  const pending = unfulfilledOnDate(schedule, day, sourceDate, now);
  if (!pending.some((entry) => entry.fromDate === move.from_date)) return null;

  const overrides = [
    ...schedule.workoutScheduleOverrides.filter((entry) => !sameOrigin(entry)),
    move
  ];
  const atDestination = unfulfilledOnDate(
    schedule,
    day,
    move.to_date,
    now,
    overrides
  );
  return atDestination.some((entry) => entry.fromDate === move.from_date)
    ? overrides
    : null;
}

export function getWorkoutCancelMoveOverrides(
  schedule: TrackerSchedule,
  dayId: string,
  fromDate: string,
  now = new Date()
) {
  const move = schedule.workoutScheduleOverrides.find(
    (entry) => entry.workout_day_id === dayId && entry.from_date === fromDate
  );
  const day = schedule.workoutDays.find((entry) => entry.id === dayId);
  if (
    !move ||
    !day ||
    !unfulfilledOnDate(schedule, day, move.to_date, now).some(
      (entry) => entry.fromDate === fromDate
    )
  )
    return null;
  return schedule.workoutScheduleOverrides.filter((entry) => entry !== move);
}

export function previewWorkoutMove(
  program: WorkoutProgram | undefined,
  schedule: TrackerSchedule,
  move: WorkoutScheduleOverride,
  now = new Date()
) {
  const current = getWorkoutScheduleOverview(program, schedule, now);
  if (
    !current?.missed.some(
      (entry) =>
        entry.day.id === move.workout_day_id &&
        entry.fromDate === move.from_date
    )
  )
    return null;
  const overrides = getWorkoutMoveOverrides(program, schedule, move, now);
  return overrides
    ? getWorkoutScheduleOverview(
        program,
        { ...schedule, workoutScheduleOverrides: overrides },
        now
      )
    : null;
}
