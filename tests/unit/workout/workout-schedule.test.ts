import { describe, expect, it } from 'vitest';
import {
  getWorkoutScheduleOverview,
  previewWorkoutMove
} from '@/src/features/workout/model/workout-schedule';
import {
  SEED_PROGRAM,
  SEED_WORKOUT_DAYS,
  SEED_WORKOUT_EXERCISES
} from '@/src/features/tracker/model/seed';
import type {
  WorkoutSession,
  WorkoutSet
} from '@/src/features/tracker/model/types';

const now = new Date('2026-12-09T17:30:00Z'); // 00:30 Thursday in Vietnam.
const program = { ...SEED_PROGRAM, schedule_mode: 'weekly' as const };
const workoutDays = SEED_WORKOUT_DAYS.slice(0, 3).map((day, i) => ({
  ...day,
  day_of_week: [1, 3, 5][i]!
}));
const workoutExercises = SEED_WORKOUT_EXERCISES;
const user = { id: 'owner' };
const booked = (
  id: string,
  workout_day_id: string,
  start_time: string,
  updates: Partial<WorkoutSession> = {}
): WorkoutSession => ({
  id,
  user_id: user.id,
  workout_day_id,
  start_time,
  status: 'COMPLETED',
  total_volume: 0,
  ...updates
});
const logged = (
  session: WorkoutSession,
  status: WorkoutSet['status'] = 'COMPLETED'
): WorkoutSet => ({
  id: 'set-' + session.id,
  session_id: session.id,
  status,
  workout_exercise_id: 'we-legs-1',
  set_number: 1,
  weight: 50,
  reps: 8
});
const last = booked('last', 'day-legs', '2026-12-04T12:00:00Z', {
  workout_day_name: 'Chân trước khi đổi tên'
});
const foreign = booked('foreign', 'day-push', '2026-12-07T12:00:00Z', {
  user_id: 'someone-else'
});
const empty = booked('empty', 'day-pull', '2026-12-09T12:00:00Z');
const schedule = {
  user,
  workoutDays,
  workoutExercises,
  workoutHistory: [empty, last, foreign],
  setHistory: [logged(last), logged(foreign), logged(empty, 'SKIPPED')],
  workoutScheduleOverrides: [],
  activeSession: null
};

describe('workout schedule on the overview', () => {
  it('shows the last logged workout and marks only recent, past, unlogged weekly occurrences', () => {
    const result = getWorkoutScheduleOverview(program, schedule, now);
    expect(result?.latest?.workout_day_name).toBe('Chân trước khi đổi tên');
    expect(result?.missed.map(({ day, date }) => [day.id, date])).toEqual([
      ['day-pull', '2026-12-09'],
      ['day-push', '2026-12-07']
    ]);
    expect(result?.upcoming.map(({ day, date }) => [day.id, date])).toEqual([
      ['day-legs', '2026-12-11'],
      ['day-push', '2026-12-14'],
      ['day-pull', '2026-12-16']
    ]);
  });

  it('does not backfill missed dates for a fresh plan or mark today or a continuing session as missed', () => {
    const fresh = getWorkoutScheduleOverview(
      program,
      { ...schedule, workoutHistory: [], setHistory: [] },
      now
    );
    expect(fresh?.missed).toEqual([]);
    const activeSession = booked('active', 'day-pull', '2026-12-09T16:30:00Z', {
      status: 'IN_PROGRESS'
    });
    const active = getWorkoutScheduleOverview(
      program,
      { ...schedule, activeSession },
      now
    );
    expect(active?.missed.map((entry) => entry.day.id)).toEqual(['day-push']);
    const wednesday = getWorkoutScheduleOverview(
      program,
      schedule,
      new Date('2026-12-09T12:30:00Z')
    );
    expect(wednesday?.missed.map((entry) => entry.day.id)).toEqual([
      'day-push'
    ]);
    expect(wednesday?.upcoming[0]?.day.id).toBe('day-pull');
  });

  it('recognizes missed occurrences after a dated schedule starts, including before its first completed workout', () => {
    const workoutDays = schedule.workoutDays.map((day) => ({
      ...day,
      schedule_from_date: day.id === 'day-push' ? '2026-12-07' : '2026-12-10'
    }));
    const result = getWorkoutScheduleOverview(
      program,
      { ...schedule, workoutDays, workoutHistory: [], setHistory: [] },
      now
    );
    expect(result?.missed.map((entry) => [entry.day.id, entry.date])).toEqual([
      ['day-push', '2026-12-07']
    ]);
  });

  it('does not mark a new weekday as missed before that schedule took effect', () => {
    const workoutDays = schedule.workoutDays.map((day) =>
      day.id === 'day-pull' ? { ...day, schedule_from_date: '2026-12-10' } : day
    );
    const result = getWorkoutScheduleOverview(
      program,
      { ...schedule, workoutDays },
      now
    );
    expect(result?.missed.map((entry) => entry.day.id)).toEqual(['day-push']);
  });

  it('previews a single move into a day with another workout and preserves later occurrences', () => {
    const preview = previewWorkoutMove(
      program,
      schedule,
      {
        workout_day_id: 'day-push',
        from_date: '2026-12-07',
        to_date: '2026-12-11'
      },
      now
    );
    expect(preview?.missed.map((entry) => entry.day.id)).toEqual(['day-pull']);
    expect(
      preview?.upcoming
        .slice(0, 3)
        .map(({ day, date, fromDate }) => [day.id, date, fromDate])
    ).toEqual([
      ['day-push', '2026-12-11', '2026-12-07'],
      ['day-legs', '2026-12-11', '2026-12-11'],
      ['day-push', '2026-12-14', '2026-12-14']
    ]);
    expect(schedule.workoutScheduleOverrides).toEqual([]);
  });

  it('re-moves an overdue override using its original date and keeps far-future saved moves visible', () => {
    const workoutScheduleOverrides = [
      {
        workout_day_id: 'day-push',
        from_date: '2026-12-07',
        to_date: '2026-12-08'
      }
    ];
    const input = { ...schedule, workoutScheduleOverrides };
    const result = getWorkoutScheduleOverview(program, input, now);
    expect(
      result?.missed.find((entry) => entry.day.id === 'day-push')
    ).toMatchObject({ date: '2026-12-08', fromDate: '2026-12-07' });
    const override = { ...workoutScheduleOverrides[0]!, to_date: '2027-01-04' };
    expect(
      previewWorkoutMove(program, input, override, now)
        ?.upcoming.filter((entry) => entry.date === '2027-01-04')
        .map((entry) => entry.fromDate)
    ).toEqual(['2026-12-07', '2027-01-04']);
    expect(
      previewWorkoutMove(
        program,
        input,
        { ...override, to_date: '2026-12-09' },
        now
      )
    ).toBeNull();
    expect(
      previewWorkoutMove(
        program,
        input,
        { ...override, to_date: '2027-02-30' },
        now
      )
    ).toBeNull();
    expect(
      previewWorkoutMove(
        program,
        input,
        { ...override, from_date: '2026-12-14' },
        now
      )
    ).toBeNull();
  });

  it('matches one completed session to one occurrence when a moved session shares a date with its next occurrence', () => {
    const moved = {
      workout_day_id: 'day-push',
      from_date: '2026-12-07',
      to_date: '2026-12-14'
    };
    const completed = booked('makeup', 'day-push', '2026-12-14T02:00:00Z');
    const input = {
      ...schedule,
      workoutScheduleOverrides: [moved],
      workoutHistory: [last, completed],
      setHistory: [logged(last), logged(completed)]
    };
    const result = getWorkoutScheduleOverview(
      program,
      input,
      new Date('2026-12-14T04:00:00Z')
    );
    expect(
      result?.upcoming
        .filter((entry) => entry.date === '2026-12-14')
        .map((entry) => entry.fromDate)
    ).toEqual(['2026-12-14']);
  });

  it('does not offer a move when the new occurrence would consume an already logged workout today', () => {
    const completed = booked('extra', 'day-push', '2026-12-09T17:01:00Z');
    const input = {
      ...schedule,
      workoutHistory: [last, completed],
      setHistory: [logged(last), logged(completed)]
    };
    expect(
      previewWorkoutMove(
        program,
        input,
        {
          workout_day_id: 'day-push',
          from_date: '2026-12-07',
          to_date: '2026-12-10'
        },
        now
      )
    ).toBeNull();
  });

  it('keeps the rotation in order on rest days, ignores unfinished workouts, and wraps after the last slot', () => {
    const rotation = { ...program, schedule_mode: 'rotation' as const };
    const result = getWorkoutScheduleOverview(rotation, schedule, now);
    expect(result?.missed).toEqual([]);
    expect(result?.rotationDays.map((day) => day.id)).toEqual([
      'day-push',
      'day-pull',
      'day-legs'
    ]);
    const next = booked('next', 'day-push', '2026-12-10T00:00:00+07:00');
    const updated = getWorkoutScheduleOverview(
      rotation,
      {
        ...schedule,
        workoutHistory: [...schedule.workoutHistory, next],
        setHistory: [...schedule.setHistory, logged(next)]
      },
      now
    );
    expect(updated?.rotationDays.map((day) => day.id)).toEqual([
      'day-pull',
      'day-legs',
      'day-push'
    ]);
    expect(
      previewWorkoutMove(
        rotation,
        schedule,
        {
          workout_day_id: 'day-push',
          from_date: '2026-12-07',
          to_date: '2026-12-11'
        },
        now
      )
    ).toBeNull();
  });
});
