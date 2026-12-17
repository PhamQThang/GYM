import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  calculatePersonalRecords,
  toLocalDateKey
} from '@/src/features/tracker/model/analytics';
import {
  readLegacyTrackerState,
  useTrackerStore
} from '@/src/features/tracker/model/tracker-store';
import { createBackupPayload } from '@/src/features/tracker/model/data-management';
import {
  createEmptyPersonalTracker,
  readPersonalTrackerBackup
} from '@/src/features/tracker/api/personal-tracker';
import {
  EXERCISE_CATALOG,
  SEED_EXERCISES,
  SEED_FOODS
} from '@/src/features/tracker/model/seed';
import { getProgressionSuggestion } from '@/src/features/workout/model/workout-progression';
import {
  getActiveWorkoutProgram,
  getProgramDays,
  getSessionExerciseId,
  getWorkoutFallbackExercise
} from '@/src/features/workout/model/workout-plans';
import { getSuggestedWorkoutDays } from '@/src/features/workout/model/workout-schedule';

function reloadTracker() {
  const state = useTrackerStore.getState();
  const payload = JSON.parse(JSON.stringify(createBackupPayload(state)));
  useTrackerStore.setState(useTrackerStore.getInitialState(), true);
  useTrackerStore
    .getState()
    .importState(readPersonalTrackerBackup(payload, state.user.id));
}

function importLegacyState(state: unknown, version = 4) {
  useTrackerStore
    .getState()
    .importState(readLegacyTrackerState(JSON.stringify({ state, version })));
}

it('starts the editor with an unnamed profile and zero targets', () => {
  const user = useTrackerStore.getInitialState().user;
  const account = createEmptyPersonalTracker(user.id, 'Người tập').user;

  expect(user).toEqual({ ...account, name: '' });
  expect(user).toMatchObject({
    current_weight: 0,
    target_weight: 0,
    target_calories: 0,
    target_protein: 0,
    target_carbs: 0,
    target_fat: 0
  });
});

describe('personal workout plans', () => {
  const get = useTrackerStore.getState;
  const fields = {
    name: 'Push cá nhân',
    day_of_week: 1,
    focus: 'Ngực',
    notes: 'Khởi động'
  };
  const planSlot = (id: string) =>
    get().workoutExercises.find((exercise) => exercise.id === id)!;
  const start = (slotId: string) => {
    const slot = planSlot(slotId);
    get().startWorkout(slot.workout_day_id);
    get().loadPlannedSets(slot);
    return slot;
  };
  const record = (weight = 30, reps = 12) => {
    for (const set of get().activeSets) {
      get().updateSet(set.id, weight, reps);
      get().completeSet(set.id);
    }
  };
  const save = () => get().endWorkout();
  const nextDays = (now = new Date()) => {
    const state = get();
    return getSuggestedWorkoutDays(
      getActiveWorkoutProgram(state.programs, state.activeProgramId),
      state,
      now
    ).map((day) => day.id);
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T06:00:00Z'));
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
  });
  afterEach(() => vi.useRealTimers());

  it('creates, clones, renames and selects independent plans across reloads (KH1)', () => {
    start('we-push-1');
    record();
    save();
    get().updateWorkoutExercise('we-push-1', { progression_increment_kg: 2.5 });

    const blankId = get().createWorkoutProgram('Tập ở nhà')!;
    expect(getProgramDays(get().workoutDays, blankId)).toEqual([]);
    const copyId = get().createWorkoutProgram('Lịch cá nhân', 'prog-hyp-5x')!;
    const copyDays = getProgramDays(get().workoutDays, copyId);
    const firstDay = copyDays[0]!;
    const firstSlot = get().workoutExercises.find(
      (exercise) => exercise.workout_day_id === firstDay.id
    )!;
    expect(firstDay.id).not.toBe('day-push');
    expect(firstSlot.id).not.toBe('we-push-1');
    expect(firstSlot).toMatchObject({
      progression_increment_kg: 2.5,
      planned_sets: 4,
      rep_range_max: 10,
      rest_seconds: 90
    });
    expect(
      get().workoutHistory.map((session) => session.workout_day_id)
    ).toEqual(['day-push']);

    get().renameWorkoutProgram(copyId, 'Lịch Push Pull Legs');
    get().selectWorkoutProgram(copyId);
    reloadTracker();
    expect(
      getActiveWorkoutProgram(get().programs, get().activeProgramId)?.name
    ).toBe('Lịch Push Pull Legs');
    expect(get().activeProgramId).toBe(copyId);
    expect(getProgramDays(get().workoutDays, copyId)).toEqual(copyDays);
  });

  it('removes an unused draft and archives a used plan with all day and set references (KH2)', () => {
    const draft = get().createWorkoutProgram('Nháp')!;
    get().addWorkoutDay(draft, fields);
    const draftDay = getProgramDays(get().workoutDays, draft)[0]!;
    get().addExerciseToDay(draftDay.id, { exercise_id: 'ex-bench' });
    get().removeWorkoutProgram(draft);
    expect(get().programs.some((program) => program.id === draft)).toBe(false);
    expect(
      get().workoutExercises.some(
        (exercise) => exercise.workout_day_id === draftDay.id
      )
    ).toBe(false);

    const used = get().createWorkoutProgram('Đã dùng')!;
    get().addWorkoutDay(used, fields);
    const usedDay = getProgramDays(get().workoutDays, used)[0]!;
    get().addExerciseToDay(usedDay.id, {
      exercise_id: 'ex-bench',
      planned_sets: 1
    });
    const slot = get().workoutExercises.find(
      (exercise) => exercise.workout_day_id === usedDay.id
    )!;
    get().selectWorkoutProgram(used);
    start(slot.id);
    record();
    save();
    get().removeWorkoutProgram(used);
    expect(
      get().programs.find((program) => program.id === used)?.is_archived
    ).toBe(true);
    expect(
      getActiveWorkoutProgram(get().programs, get().activeProgramId)?.id
    ).toBe('prog-hyp-5x');
    expect(get().setHistory[0]?.workout_exercise_id).toBe(slot.id);
    expect(get().workoutHistory[0]?.workout_day_name).toBe(fields.name);
    get().restoreWorkoutProgram(used);
    get().selectWorkoutProgram(used);
    expect(
      getActiveWorkoutProgram(get().programs, get().activeProgramId)?.id
    ).toBe(used);
  });

  it('edits and reorders days while preserving names in legacy history (KH3)', () => {
    start('we-push-1');
    record();
    save();
    useTrackerStore.setState({
      workoutHistory: get().workoutHistory.map((session) => ({
        ...session,
        workout_day_name: undefined
      }))
    });
    const oldName = get().workoutDays.find(
      (day) => day.id === 'day-push'
    )!.name;
    get().updateWorkoutDay('day-push', fields);
    get().cloneWorkoutDay('day-push');
    const copy = getProgramDays(get().workoutDays, 'prog-hyp-5x').at(-1)!;
    const copyExercises = get().workoutExercises.filter(
      (exercise) => exercise.workout_day_id === copy.id
    );
    expect(copy).toMatchObject({
      name: 'Push cá nhân (bản sao)',
      notes: fields.notes
    });
    expect(copyExercises).toHaveLength(6);
    expect(copyExercises[0]?.id).not.toBe('we-push-1');
    expect(get().workoutHistory[0]?.workout_day_name).toBe(oldName);

    get().moveWorkoutDay('day-push', 1);
    expect(getProgramDays(get().workoutDays, 'prog-hyp-5x')[1]?.id).toBe(
      'day-push'
    );
    get().setWorkoutDayArchived('day-push', true);
    expect(
      getProgramDays(get().workoutDays, 'prog-hyp-5x').some(
        (day) => day.id === 'day-push'
      )
    ).toBe(false);
    get().setWorkoutDayArchived('day-push', false);
    expect(
      getProgramDays(get().workoutDays, 'prog-hyp-5x').some(
        (day) => day.id === 'day-push'
      )
    ).toBe(true);
  });

  it('copies a day and active exercise settings to a chosen program and weekday without moving logs', () => {
    const slot = start('we-push-1');
    record();
    save();
    get().updateWorkoutExercise(slot.id, {
      progression_increment_kg: 2.5,
      fallback_exercise_id: 'ex-bench'
    });
    const removed = get().workoutExercises.find(
      (entry) =>
        entry.workout_day_id === slot.workout_day_id && entry.id !== slot.id
    )!;
    get().removeExerciseFromDay(removed.id);
    const target = get().createWorkoutProgram('Lịch tại nhà')!;
    get().addWorkoutDay(target, { ...fields, name: 'Ngày có sẵn' });
    const history = structuredClone(get().workoutHistory);
    const logs = structuredClone(get().setHistory);
    const source = structuredClone(
      get().workoutDays.find((day) => day.id === slot.workout_day_id)
    );
    const overrides = [
      {
        workout_day_id: slot.workout_day_id,
        from_date: '2026-12-07',
        to_date: '2026-12-08'
      }
    ];
    useTrackerStore.setState({ workoutScheduleOverrides: overrides });

    const destination = {
      programId: target,
      fields: { ...fields, day_of_week: 5, name: '  Push tại nhà  ' }
    };
    const copyId = get().cloneWorkoutDay(slot.workout_day_id, destination);
    expect(copyId).toBeDefined();
    expect(copyId).not.toBe(slot.workout_day_id);
    reloadTracker();

    const [first, copied] = getProgramDays(get().workoutDays, target);
    expect(first?.name).toBe('Ngày có sẵn');
    expect(copied).toMatchObject({
      ...destination.fields,
      id: copyId,
      program_id: target,
      name: 'Push tại nhà',
      schedule_from_date: toLocalDateKey(new Date())
    });
    const copiedSlots = get().workoutExercises.filter(
      (entry) => entry.workout_day_id === copyId
    );
    expect(copiedSlots).toHaveLength(5);
    expect(copiedSlots[0]).toMatchObject({
      exercise_id: slot.exercise_id,
      planned_sets: slot.planned_sets,
      rep_range_min: slot.rep_range_min,
      rep_range_max: slot.rep_range_max,
      rest_seconds: slot.rest_seconds,
      progression_increment_kg: 2.5,
      fallback_exercise_id: 'ex-bench'
    });
    expect(copiedSlots.map((entry) => entry.id)).not.toContain(slot.id);
    expect(get().workoutDays.find((day) => day.id === source?.id)).toEqual(
      source
    );
    expect(
      getActiveWorkoutProgram(get().programs, get().activeProgramId)?.id
    ).toBe('prog-hyp-5x');
    expect(get().workoutHistory).toEqual(history);
    expect(get().setHistory).toEqual(logs);
    expect(get().workoutScheduleOverrides).toEqual(overrides);
  });

  it('rejects unavailable destinations and invalid day fields without adding copies', () => {
    const before = structuredClone(get().workoutDays);
    expect(
      get().cloneWorkoutDay('day-push', { programId: 'missing', fields })
    ).toBeUndefined();
    expect(
      get().cloneWorkoutDay('day-push', {
        programId: 'prog-hyp-5x',
        fields: { ...fields, day_of_week: 7 }
      })
    ).toBeUndefined();
    expect(
      get().cloneWorkoutDay('day-push', {
        programId: 'prog-hyp-5x',
        fields: { ...fields, name: ' ' }
      })
    ).toBeUndefined();
    expect(get().workoutDays).toEqual(before);
  });

  it('advances a rotation after a logged workout and wraps after the last day (KH4)', () => {
    get().setWorkoutScheduleMode('prog-hyp-5x', 'rotation');
    expect(nextDays()).toEqual(['day-push']);
    start('we-push-1');
    record();
    save();
    expect(nextDays(new Date('2026-12-10T05:00:00Z'))).toEqual(['day-pull']);
    start('we-pull-1');
    save();
    expect(nextDays()).toEqual(['day-pull']);
    start(
      get().workoutExercises.find(
        (exercise) => exercise.workout_day_id === 'day-lower'
      )!.id
    );
    record();
    save();
    expect(nextDays()).toEqual(['day-push']);
  });

  it('moves just one weekly occurrence and restores it on cancellation (KH4)', () => {
    const monday = new Date('2026-12-07T06:00:00Z');
    const tuesday = new Date('2026-12-08T06:00:00Z');
    const followingMonday = new Date('2026-12-14T06:00:00Z');
    expect(
      get().rescheduleWorkoutDay({
        workout_day_id: 'day-push',
        from_date: '2026-12-07',
        to_date: '2026-12-08'
      })
    ).toBe(true);
    expect(
      get().rescheduleWorkoutDay({
        workout_day_id: 'day-push',
        from_date: '2026-12-08',
        to_date: '2026-12-09'
      })
    ).toBe(false);
    reloadTracker();
    expect(nextDays(monday)).toEqual([]);
    expect(nextDays(tuesday)).toEqual(['day-push', 'day-pull']);
    expect(nextDays(followingMonday)).toEqual(['day-push']);
    get().cancelWorkoutReschedule('day-push', '2026-12-07');
    expect(nextDays(monday)).toEqual(['day-push']);
    expect(nextDays(tuesday)).toEqual(['day-pull']);
  });

  it('rejects moves of a logged occurrence and of a missed occurrence into an already logged destination', () => {
    const monday = '2026-12-07',
      tuesday = '2026-12-08',
      followingMonday = '2026-12-14';
    start('we-push-1');
    record();
    save();
    expect(
      get().rescheduleWorkoutDay({
        workout_day_id: 'day-push',
        from_date: monday,
        to_date: tuesday
      })
    ).toBe(false);

    vi.setSystemTime(new Date('2026-12-15T06:00:00Z'));
    start('we-push-1');
    record();
    save();
    expect(
      get().rescheduleWorkoutDay({
        workout_day_id: 'day-push',
        from_date: followingMonday,
        to_date: '2026-12-15'
      })
    ).toBe(false);
    expect(get().workoutScheduleOverrides).toEqual([]);
  });

  it('does not cancel an occurrence that was already completed on the moved date', () => {
    const move = {
      workout_day_id: 'day-push',
      from_date: '2026-12-07',
      to_date: '2026-12-08'
    };
    expect(get().rescheduleWorkoutDay(move)).toBe(true);
    vi.setSystemTime(new Date('2026-12-08T06:00:00Z'));
    start('we-push-1');
    record();
    save();
    expect(
      get().cancelWorkoutReschedule(move.workout_day_id, move.from_date)
    ).toBe(false);
    expect(get().workoutScheduleOverrides).toEqual([move]);
  });

  it('dates newly created days and edits to their weekday while preserving the date for name changes', () => {
    const programId = get().createWorkoutProgram('Giáo án mới')!;
    get().addWorkoutDay(programId, fields);
    const dayId = get().workoutDays.find(
      (day) => day.program_id === programId
    )!.id;
    expect(
      get().workoutDays.find((day) => day.id === dayId)?.schedule_from_date
    ).toBe('2026-12-07');
    vi.setSystemTime(new Date('2026-12-09T06:00:00Z'));
    get().updateWorkoutDay(dayId, { ...fields, day_of_week: 3 });
    expect(
      get().workoutDays.find((day) => day.id === dayId)?.schedule_from_date
    ).toBe('2026-12-09');
    vi.setSystemTime(new Date('2026-12-10T06:00:00Z'));
    get().updateWorkoutDay(dayId, {
      ...fields,
      day_of_week: 3,
      name: 'Ngày đã đổi tên'
    });
    reloadTracker();
    expect(
      get().workoutDays.find((day) => day.id === dayId)?.schedule_from_date
    ).toBe('2026-12-09');
  });

  it.each([true, false])(
    'starts the fallback schedule today after removing the active program (system = %s)',
    (isSystem) => {
      vi.setSystemTime(new Date('2026-12-06T06:00:00Z'));
      const initial = getActiveWorkoutProgram(
        get().programs,
        get().activeProgramId
      )!;
      useTrackerStore.setState((state) => ({
        programs: state.programs.map((program) =>
          program.id === initial.id
            ? { ...program, is_system: isSystem }
            : program
        )
      }));
      const fallback = get().createWorkoutProgram('Giáo án dự phòng')!;
      get().addWorkoutDay(fallback, fields);
      const dayId = get().workoutDays.find(
        (day) => day.program_id === fallback
      )!.id;
      get().addExerciseToDay(dayId, { exercise_id: 'ex-bench' });
      vi.setSystemTime(new Date('2026-12-08T06:00:00Z'));
      get().removeWorkoutProgram(initial.id);

      expect(
        getActiveWorkoutProgram(get().programs, get().activeProgramId)?.id
      ).toBe(fallback);
      expect(
        get().workoutDays.find((day) => day.id === dayId)?.schedule_from_date
      ).toBe('2026-12-08');
    }
  );

  it('keeps the original key editable when a saved move outlives a change to the workout weekday', () => {
    const move = {
      workout_day_id: 'day-push',
      from_date: '2026-12-07',
      to_date: '2026-12-08'
    };
    expect(get().rescheduleWorkoutDay(move)).toBe(true);
    get().updateWorkoutDay('day-push', { ...fields, day_of_week: 4 });
    expect(get().rescheduleWorkoutDay({ ...move, to_date: '2026-12-09' })).toBe(
      true
    );
    expect(get().workoutScheduleOverrides).toEqual([
      { ...move, to_date: '2026-12-09' }
    ]);
  });

  it('keeps substitutions through reload, records the real exercise and keeps both progressions separate (KH5)', () => {
    const slotId = 'we-push-1';
    get().updateWorkoutExercise(slotId, {
      planned_sets: 3,
      rep_range_max: 12,
      progression_increment_kg: 2.5
    });
    start(slotId);
    record(30);
    save();
    vi.setSystemTime(new Date('2026-12-08T06:00:00Z'));
    const slot = start(slotId);
    get().substituteWorkoutExercise(slotId, 'ex-bench');
    expect(
      get().activeSets.map((set) => [set.exercise_id, set.weight, set.reps])
    ).toEqual(Array.from({ length: 3 }, () => ['ex-bench', 0, 12]));
    reloadTracker();
    expect(getSessionExerciseId(get().activeSession!, slot)).toBe('ex-bench');
    get().loadPlannedSets(slot);
    expect(get().activeSets).toHaveLength(3);

    record(45);
    const sets = get().activeSets;
    get().substituteWorkoutExercise(slotId, slot.exercise_id);
    expect(get().activeSets).toBe(sets);
    save();
    const state = get();
    expect(
      calculatePersonalRecords(
        state.setHistory,
        state.workoutHistory,
        state.workoutExercises,
        state.exercises
      ).map((pr) => [pr.exerciseId, pr.bestSet.weight])
    ).toEqual([
      ['ex-bench', 45],
      [slot.exercise_id, 30]
    ]);
    expect(planSlot(slotId).exercise_id).toBe(slot.exercise_id);

    start(slotId);
    expect(getProgressionSuggestion(slot, get())?.weight).toBe(32.5);
    get().substituteWorkoutExercise(slotId, 'ex-bench');
    expect(get().activeSets.map((set) => set.weight)).toEqual([45, 45, 45]);
    expect(getProgressionSuggestion(slot, get())?.weight).toBe(47.5);
    get().substituteWorkoutExercise(slotId, slot.exercise_id);
    expect(get().activeSets.map((set) => set.weight)).toEqual([30, 30, 30]);
  });

  it('prefills a legacy substitution using the session exercise without mixing the original history', () => {
    const slotId = 'we-push-1';
    const slot = start(slotId);
    record(50, 8);
    save();

    vi.setSystemTime(new Date('2026-12-08T06:00:00Z'));
    start(slotId);
    get().substituteWorkoutExercise(slotId, 'ex-bench');
    record(35, 11);
    const legacySessionId = get().activeSession!.id;
    save();
    useTrackerStore.setState((state) => ({
      setHistory: state.setHistory.map((set) =>
        set.session_id === legacySessionId
          ? { ...set, exercise_id: undefined }
          : set
      )
    }));
    expect(
      get()
        .getLastSessionSets('ex-bench', slotId)
        .map((set) => [set.weight, set.reps])
    ).toEqual(Array.from({ length: 4 }, () => [35, 11]));
    expect(
      get()
        .getLastSessionSets(slot.exercise_id, slotId)
        .map((set) => [set.weight, set.reps])
    ).toEqual(Array.from({ length: 4 }, () => [50, 8]));
    reloadTracker();
    start(slotId);
    get().substituteWorkoutExercise(slotId, 'ex-bench');
    expect(get().activeSets.map((set) => [set.weight, set.reps])).toEqual(
      Array.from({ length: 4 }, () => [35, 11])
    );
  });

  it('prefills the same set number when a saved session has only its second set', () => {
    const slot = start('we-push-1');
    const second = get().activeSets[1]!;
    get().updateSet(second.id, 55, 8);
    get().completeSet(second.id);
    save();

    start(slot.id);
    expect(get().activeSets.map((set) => [set.weight, set.reps])).toEqual([
      [0, slot.rep_range_max],
      [55, 8],
      [0, slot.rep_range_max],
      [0, slot.rep_range_max]
    ]);
  });

  it('prefers the requested slot within the latest completed workout of the exercise', () => {
    const slot = start('we-push-1');
    const repeated = { ...slot, id: 'repeated-slot', order_index: 10 };
    useTrackerStore.setState((state) => ({
      workoutExercises: [...state.workoutExercises, repeated]
    }));
    get().loadPlannedSets(repeated);
    record(50, 8);
    const repeatedSet = get().activeSets.find(
      (set) => set.workout_exercise_id === repeated.id
    )!;
    get().uncompleteSet(repeatedSet.id);
    get().updateSet(repeatedSet.id, 52.5, 7);
    get().completeSet(repeatedSet.id);
    save();

    expect(
      get().getLastSessionSets(slot.exercise_id, repeated.id)[0]?.weight
    ).toBe(52.5);
    expect(get().getLastSessionSets(slot.exercise_id, slot.id)[0]?.weight).toBe(
      50
    );
    vi.setSystemTime(new Date('2026-12-08T06:00:00Z'));
    start(slot.id);
    record(55, 6);
    save();
    expect(
      get().getLastSessionSets(slot.exercise_id, repeated.id)[0]?.weight
    ).toBe(55);
  });

  it('saves, copies, uses and clears a fallback without changing the original exercise (KH8)', () => {
    const slotId = 'we-push-1';
    const fallbackId = 'ex-pec-deck';
    const originalId = planSlot(slotId).exercise_id;
    get().updateWorkoutExercise(slotId, { fallback_exercise_id: fallbackId });
    reloadTracker();
    expect(planSlot(slotId).fallback_exercise_id).toBe(fallbackId);

    get().cloneWorkoutDay('day-push');
    const copiedProgram = get().createWorkoutProgram('Bản sao', 'prog-hyp-5x')!;
    const copiedDays = getProgramDays(get().workoutDays, copiedProgram);
    const slotsWithFallback = get().workoutExercises.filter(
      (slot) => slot.fallback_exercise_id === fallbackId
    );
    expect(slotsWithFallback).toHaveLength(4);
    expect(
      slotsWithFallback.filter((slot) =>
        copiedDays.some((day) => day.id === slot.workout_day_id)
      )
    ).toHaveLength(2);

    const slot = start(slotId);
    const fallback = getWorkoutFallbackExercise(slot, get().exercises)!;
    get().substituteWorkoutExercise(slot.id, fallback.id);
    expect(get().activeSets).toHaveLength(slot.planned_sets);
    expect(
      get().activeSets.every(
        (set) =>
          set.exercise_id === fallbackId && set.reps === slot.rep_range_max
      )
    ).toBe(true);
    reloadTracker();
    expect(getSessionExerciseId(get().activeSession!, slot)).toBe(fallbackId);
    record();
    save();
    expect(get().setHistory.map((set) => set.exercise_id)).toEqual(
      Array(slot.planned_sets).fill(fallbackId)
    );
    expect(planSlot(slotId)).toMatchObject({
      exercise_id: originalId,
      fallback_exercise_id: fallbackId
    });

    get().updateWorkoutExercise(slotId, { fallback_exercise_id: undefined });
    expect(planSlot(slotId).fallback_exercise_id).toBeUndefined();
  });

  it('rejects invalid fallbacks and keeps existing settings after an exercise is hidden (KH8)', () => {
    const slotId = 'we-push-1';
    const fallbackId = 'ex-bench';
    get().updateWorkoutExercise(slotId, { fallback_exercise_id: fallbackId });
    get().hideExercise(fallbackId);
    expect(
      getWorkoutFallbackExercise(planSlot(slotId), get().exercises)
    ).toBeUndefined();
    get().updateWorkoutExercise(slotId, { planned_sets: 5 });
    expect(planSlot(slotId)).toMatchObject({
      planned_sets: 5,
      fallback_exercise_id: fallbackId
    });

    get().updateWorkoutExercise(slotId, {
      fallback_exercise_id: planSlot(slotId).exercise_id
    });
    get().updateWorkoutExercise(slotId, {
      fallback_exercise_id: 'missing-exercise'
    });
    get().updateWorkoutExercise('we-push-3', {
      fallback_exercise_id: fallbackId
    });
    expect(planSlot(slotId).fallback_exercise_id).toBe(fallbackId);
    expect(planSlot('we-push-3').fallback_exercise_id).toBeUndefined();
  });

  it('updates legacy exercise names on reload and import while keeping history and custom names (KH9)', () => {
    start('we-push-1');
    record(30);
    save();
    const legacyName = 'Đẩy Ngực Dốc Lên (Máy Smith)';
    const legacyExercises = get().exercises.map((exercise) =>
      exercise.id === 'ex-incline-smith'
        ? { ...exercise, name: legacyName, is_modified: true, is_active: false }
        : exercise
    );
    const custom = {
      ...legacyExercises[0]!,
      id: 'ex-custom-my-exercise',
      name: 'Bài riêng của tôi',
      is_custom: true,
      is_system: false,
      is_modified: true
    };
    const setHistory = get().setHistory;
    importLegacyState({
      ...createBackupPayload(get()).data,
      exercises: [...legacyExercises, custom]
    });
    expect(
      get().exercises.find((exercise) => exercise.id === 'ex-incline-smith')
    ).toMatchObject({
      name: 'Smith Machine Incline Bench Press',
      is_modified: true,
      is_active: false
    });
    expect(get().exercises).toContainEqual(custom);
    expect(get().setHistory).toEqual(setHistory);
    expect(
      calculatePersonalRecords(
        get().setHistory,
        get().workoutHistory,
        get().workoutExercises,
        get().exercises
      )[0]
    ).toMatchObject({
      exerciseId: 'ex-incline-smith',
      exerciseName: 'Smith Machine Incline Bench Press'
    });

    get().importState({ exercises: [...legacyExercises, custom] });
    expect(
      get().exercises.find((exercise) => exercise.id === 'ex-incline-smith')
        ?.name
    ).toBe('Smith Machine Incline Bench Press');
    expect(get().exercises).toContainEqual(custom);
  });

  it('merges the expanded catalog into old tracker data and persists new plan references (KH10)', () => {
    const importedId = 'ex-freedb-Incline_Dumbbell_Press';
    const custom = {
      ...SEED_EXERCISES[0]!,
      id: 'ex-custom-old',
      name: 'My custom press',
      is_custom: true,
      is_system: false
    };
    const oldExercises = [...SEED_EXERCISES, custom];
    importLegacyState({
      ...createBackupPayload(get()).data,
      exercises: oldExercises
    });
    expect(get().exercises).toHaveLength(EXERCISE_CATALOG.length + 1);
    expect(get().exercises).toContainEqual(custom);

    get().importState({ exercises: oldExercises });
    expect(get().exercises).toHaveLength(EXERCISE_CATALOG.length + 1);
    get().addExerciseToDay('day-push', { exercise_id: importedId });
    get().updateWorkoutExercise('we-push-1', {
      fallback_exercise_id: importedId
    });
    reloadTracker();
    expect(get().workoutExercises).toContainEqual(
      expect.objectContaining({
        workout_day_id: 'day-push',
        exercise_id: importedId
      })
    );
    expect(planSlot('we-push-1').fallback_exercise_id).toBe(importedId);
    start('we-push-1');
    get().substituteWorkoutExercise('we-push-1', importedId);
    expect(get().activeSets[0]?.exercise_id).toBe(importedId);
  });
});

describe('personal workout progression', () => {
  const exerciseId = 'we-push-1';
  const getState = useTrackerStore.getState;
  const planFor = (id: string) =>
    getState().workoutExercises.find((plan) => plan.id === id)!;
  const openWorkout = (id = exerciseId) => {
    const plan = planFor(id);
    getState().startWorkout(plan.workout_day_id);
    getState().loadPlannedSets(plan);
  };
  const logSets = (reps: number[], weights = reps.map(() => 30)) => {
    getState()
      .activeSets.slice(0, reps.length)
      .forEach((set, index) => {
        getState().updateSet(set.id, weights[index]!, reps[index]!);
        getState().completeSet(set.id);
      });
  };
  const saveWorkout = () => getState().endWorkout();
  const suggestion = () =>
    getProgressionSuggestion(planFor(exerciseId), getState());

  beforeEach(() => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
    getState().updateWorkoutExercise(exerciseId, {
      planned_sets: 3,
      rep_range_min: 8,
      rep_range_max: 12,
      progression_increment_kg: 2.5
    });
  });

  it('persists a valid increment, rejects invalid increments, and allows clearing it (TC1)', () => {
    for (const increment of [0, -1, 2.555, Infinity]) {
      getState().updateWorkoutExercise(exerciseId, {
        progression_increment_kg: increment
      });
      expect(planFor(exerciseId).progression_increment_kg).toBe(2.5);
    }
    reloadTracker();
    expect(planFor(exerciseId).progression_increment_kg).toBe(2.5);
    getState().updateWorkoutExercise(exerciseId, {
      progression_increment_kg: undefined
    });
    reloadTracker();
    expect(planFor(exerciseId).progression_increment_kg).toBeUndefined();
  });

  it('keeps the prefill until accepted, then applies once to the planned sets and survives reload (TC2, TC6)', () => {
    openWorkout();
    logSets([12, 12, 12]);
    saveWorkout();
    openWorkout();
    getState().addSet(exerciseId);
    getState().loadPlannedSets(planFor('we-push-2'));

    const { activeSets, setHistory, workoutHistory, workoutExercises } =
      getState();
    expect(
      activeSets.slice(0, 3).map(({ weight, reps }) => [weight, reps])
    ).toEqual([
      [30, 12],
      [30, 12],
      [30, 12]
    ]);
    expect(suggestion()).toMatchObject({
      increaseWeight: true,
      weight: 32.5,
      sets: [{ reps: 8 }, { reps: 8 }, { reps: 8 }]
    });

    getState().applyProgressionSuggestion(exerciseId);
    const updatedSets = getState().activeSets;
    expect(
      updatedSets.slice(0, 3).map(({ weight, reps }) => [weight, reps])
    ).toEqual([
      [32.5, 8],
      [32.5, 8],
      [32.5, 8]
    ]);
    expect(updatedSets.slice(3)).toEqual(activeSets.slice(3));
    expect(getState()).toMatchObject({
      setHistory,
      workoutHistory,
      workoutExercises
    });
    expect(suggestion()).toBeNull();
    getState().applyProgressionSuggestion(exerciseId);
    expect(getState().activeSets).toBe(updatedSets);

    reloadTracker();
    getState().loadPlannedSets(planFor(exerciseId));
    expect(getState().activeSets).toEqual(updatedSets);
    expect(suggestion()).toBeNull();
  });

  it('increases only reps that are below the upper bound without increasing weight (TC3)', () => {
    openWorkout();
    logSets([12, 11, 10]);
    saveWorkout();
    openWorkout();
    expect(suggestion()).toMatchObject({
      increaseWeight: false,
      weight: 30,
      sets: [{ reps: 12 }, { reps: 12 }, { reps: 11 }]
    });
    getState().applyProgressionSuggestion(exerciseId);
    expect(
      getState().activeSets.map(({ weight, reps }) => [weight, reps])
    ).toEqual([
      [30, 12],
      [30, 12],
      [30, 11]
    ]);
  });

  it('requires history and remains disabled when the increment is cleared (TC4)', () => {
    openWorkout();
    expect(suggestion()).toBeNull();
    logSets([12, 12, 12]);
    saveWorkout();
    getState().updateWorkoutExercise(exerciseId, {
      progression_increment_kg: undefined
    });
    openWorkout();
    expect(suggestion()).toBeNull();
  });

  it.each([
    { label: 'missing sets', reps: [12, 12], weights: [30, 30] },
    {
      label: 'a set below the rep floor',
      reps: [7, 12, 12],
      weights: [30, 30, 30]
    },
    { label: 'mixed weights', reps: [12, 12, 12], weights: [30, 32.5, 30] },
    { label: 'zero load', reps: [12, 12, 12], weights: [0, 0, 0] },
    { label: 'no completed sets for this slot', reps: [], weights: [] }
  ])('uses the latest session even with $label (TC4)', ({ reps, weights }) => {
    openWorkout();
    logSets([12, 12, 12]);
    saveWorkout();
    openWorkout();
    logSets(reps, weights);
    getState().addSet('we-push-2');
    getState().completeSet(getState().activeSets.at(-1)!.id);
    saveWorkout();
    openWorkout();
    expect(suggestion()).toBeNull();
  });

  it('isolates the slot when the same exercise is assigned on a second day (TC5)', () => {
    getState().addExerciseToDay('day-pull', {
      exercise_id: planFor(exerciseId).exercise_id
    });
    const otherPlan = getState().workoutExercises.find(
      (plan) =>
        plan.workout_day_id === 'day-pull' &&
        plan.exercise_id === planFor(exerciseId).exercise_id
    )!;
    openWorkout(otherPlan.id);
    logSets([12, 12, 12]);
    saveWorkout();
    openWorkout();
    expect(suggestion()).toBeNull();
  });

  it.each(['add', 'duplicate'])(
    'counts a deleted planned set as missing after %s (TC5)',
    (action) => {
      openWorkout();
      getState().removeSet(getState().activeSets[1]!.id);
      if (action === 'add') getState().addSet(exerciseId);
      else getState().duplicateSet(getState().activeSets[0]!.id);
      logSets([12, 12, 12]);
      saveWorkout();
      expect(getState().setHistory[2]?.is_extra).toBe(true);
      openWorkout();
      expect(suggestion()).toBeNull();
    }
  );

  it.each(['complete', 'remove'])(
    'blocks application after a planned set was affected by %s (TC7)',
    (action) => {
      openWorkout();
      logSets([12, 12, 12]);
      saveWorkout();
      openWorkout();
      const id = getState().activeSets[0]!.id;
      if (action === 'complete') getState().completeSet(id);
      else getState().removeSet(id);
      const before = getState().activeSets;
      getState().applyProgressionSuggestion(exerciseId);
      expect(suggestion()).toBeNull();
      expect(getState().activeSets).toBe(before);
    }
  );
});

// Mock crypto.randomUUID for Vitest/jsdom environment if it doesn't exist
if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.randomUUID) {
  Object.defineProperty(globalThis, 'crypto', {
    value: {
      randomUUID: () => 'mock-uuid-' + Math.random().toString(36).substring(2)
    },
    writable: true
  });
}

describe('useTrackerStore mutations', () => {
  vi.stubGlobal('crypto', {
    randomUUID: () => 'uuid-' + Math.random().toString(36).substring(2)
  });

  beforeEach(() => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
    // Reset store before each test
    useTrackerStore.setState({
      activeSession: null,
      activeSets: [],
      workoutExercises: [
        {
          id: 'we-1',
          workout_day_id: 'wd-1',
          exercise_id: 'ex-1',
          order_index: 0,
          planned_sets: 3,
          rep_range_min: 8,
          rep_range_max: 12,
          rest_seconds: 60,
          notes: '',
          is_active: true,
          is_system: false,
          is_modified: false
        }
      ],
      exercises: []
    });
  });

  describe('ID generation & Session creation', () => {
    it('sets up a new session with empty loaded_planned_exercises', () => {
      useTrackerStore.getState().startWorkout('wd-1');
      const session = useTrackerStore.getState().activeSession;
      expect(session).not.toBeNull();
      expect(session?.loaded_planned_exercises).toEqual([]);
      expect(typeof session?.id).toBe('string');
      expect(session?.id.length).toBeGreaterThan(10);
    });
  });

  describe('loadPlannedSets duplicate protection', () => {
    it('loads planned sets once and prevents respawning upon consecutive calls', () => {
      useTrackerStore.getState().startWorkout('wd-1');
      const we = useTrackerStore.getState().workoutExercises[0];
      if (!we) return;

      // Load first time
      useTrackerStore.getState().loadPlannedSets(we);
      const session = useTrackerStore.getState().activeSession;
      let activeSets = useTrackerStore.getState().activeSets;

      expect(activeSets.length).toBe(3);
      expect(session?.loaded_planned_exercises).toContain('we-1');

      // Delete all active sets manually (simulating user intention)
      useTrackerStore.setState({ activeSets: [] });

      // Try to load again
      useTrackerStore.getState().loadPlannedSets(we);
      activeSets = useTrackerStore.getState().activeSets;

      // MUST remain 0, because it was already loaded
      expect(activeSets.length).toBe(0);
    });
  });

  describe('set_number contiguous renumbering', () => {
    it('renumbers sets properly after delete and duplicate', () => {
      useTrackerStore.getState().startWorkout('wd-1');
      const weId = 'we-1';

      // Manually add 3 sets
      useTrackerStore.getState().addSet(weId);
      useTrackerStore.getState().addSet(weId);
      useTrackerStore.getState().addSet(weId);

      let sets = useTrackerStore.getState().activeSets;
      expect(sets.length).toBe(3);
      expect(sets.map((s) => s.set_number)).toEqual([1, 2, 3]);

      // Delete set 2
      const set2Id = sets[1]?.id;
      if (!set2Id) return;
      useTrackerStore.getState().removeSet(set2Id);

      sets = useTrackerStore.getState().activeSets;
      expect(sets.length).toBe(2);
      // It should renumber "1, 3" to "1, 2"
      expect(sets.map((s) => s.set_number)).toEqual([1, 2]);

      // Duplicate set 1
      const set1Id = sets[0]?.id;
      if (!set1Id) return;
      useTrackerStore.getState().duplicateSet(set1Id);

      sets = useTrackerStore.getState().activeSets;
      expect(sets.length).toBe(3);
      // New set is appended, so numbering is 1, 2, 3
      expect(sets.map((s) => s.set_number)).toEqual([1, 2, 3]);
    });
  });

  describe('Nutrition R-01: historical dates', () => {
    it('keeps today separate after logging on a previous Vietnam date', () => {
      useTrackerStore.setState({ waterLogs: {} });
      const { addWater } = useTrackerStore.getState();
      const today = toLocalDateKey(new Date('2026-12-08T17:30:00Z'));
      addWater(500, '2026-12-08');
      addWater(250, today);
      addWater(500, today);
      expect(useTrackerStore.getState().waterLogs).toEqual({
        '2026-12-08': 500,
        '2026-12-09': 750
      });
    });

    it('historical water logs properly', () => {
      // Use local date key for today just to be sure we are not conflicting
      useTrackerStore.setState({ waterLogs: {} });

      const historicalDate = '2026-09-10';
      useTrackerStore.getState().addWater(500, historicalDate);
      expect(useTrackerStore.getState().waterLogs[historicalDate]).toBe(500);

      useTrackerStore.getState().addWater(250, historicalDate);
      expect(useTrackerStore.getState().waterLogs[historicalDate]).toBe(750);

      // Ensure it doesn't affect today or another date
      expect(
        useTrackerStore.getState().waterLogs['2026-09-11']
      ).toBeUndefined();
    });

    it('historical meal and today behaviour logs properly', () => {
      useTrackerStore.setState({ mealItems: [] });
      const historicalDate = '2026-09-10';

      useTrackerStore.getState().logMealItem(
        'meal-1',
        {
          id: 'food-1',
          name: 'Apple',
          calories_per_serving: 95,
          protein_per_serving: 0.5,
          carbs_per_serving: 25,
          fat_per_serving: 0.3,
          serving_size: '1 quả',
          is_quick_add: false,
          is_system: true,
          is_modified: false
        },
        historicalDate
      );

      const items = useTrackerStore.getState().mealItems;
      expect(items.length).toBe(1);
      expect(items[0]?.meal_id).toBe('meal-1');
      expect(items[0]?.logged_at).toBe('2026-09-10T05:00:00.000Z');

      // Test today behavior
      // Note: testing today requires us to match the todayKey generated by toLocalDateKey(new Date())
      const todayKey = toLocalDateKey(new Date());

      useTrackerStore.getState().logMealItem(
        'meal-2',
        {
          id: 'food-2',
          name: 'Banana',
          calories_per_serving: 105,
          protein_per_serving: 1.3,
          carbs_per_serving: 27,
          fat_per_serving: 0.4,
          serving_size: '1 quả',
          is_quick_add: false,
          is_system: true,
          is_modified: false
        },
        todayKey
      );

      const items2 = useTrackerStore.getState().mealItems;
      expect(items2.length).toBe(2);
      expect(items2[1]?.meal_id).toBe('meal-2');
      // The timestamp should be the exact current ISO time, which won't end tightly in 00.000Z
      // but should just NOT be 05:00:00.000Z for sure (unless the system test runs exactly at noon VN time, which we can ignore for this simple assertion)
      expect(items2[1]?.logged_at).not.toBe(`${todayKey}T05:00:00.000Z`);
      expect(items2[1]?.logged_at).toContain('Z'); // is iso string
    });
  });

  describe('Sound Settings', () => {
    it('allows toggling soundEnabled and persists it', () => {
      // By default it might be undefined in old mocks or true in new ones, but not false
      expect(useTrackerStore.getState().user.soundEnabled).not.toBe(false);

      useTrackerStore.getState().updateUser({ soundEnabled: false });
      expect(useTrackerStore.getState().user.soundEnabled).toBe(false);

      useTrackerStore.getState().updateUser({ soundEnabled: true });
      expect(useTrackerStore.getState().user.soundEnabled).toBe(true);
    });
  });
});

describe('persistence and migration regressions', () => {
  beforeEach(() => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
  });

  afterEach(() => vi.useRealTimers());

  it('clears the previous account’s active workout when loading another account', () => {
    useTrackerStore.getState().updateUser({ id: 'different-user' });
    useTrackerStore.getState().startWorkout('day-push');
    expect(useTrackerStore.getState().activeSession?.user_id).toBe(
      'different-user'
    );
    useTrackerStore.getState().addSet('we-push-1');
    useTrackerStore.getState().startRestTimer(120);
    useTrackerStore
      .getState()
      .importState(
        createEmptyPersonalTracker('another-user', 'Second account')
      );
    expect(useTrackerStore.getState().user.id).toBe('another-user');
    expect(useTrackerStore.getState()).toMatchObject({
      activeSession: null,
      activeSets: [],
      restTimerActive: false,
      restTimerEndsAt: null,
      restTimerSeconds: 90
    });
  });

  it('ignores imported action names and inherited data properties', () => {
    const end = useTrackerStore.getState().endWorkout;
    const candidate = JSON.parse(
      '{"endWorkout":"injected","waterLogs":{"2026-11-25":500}}'
    );
    useTrackerStore.getState().importState(candidate);
    expect(useTrackerStore.getState().endWorkout).toBe(end);
    expect(useTrackerStore.getState().waterLogs).toEqual({ '2026-11-25': 500 });
    useTrackerStore.getState().importState(Object.create({ waterLogs: {} }));
    expect(useTrackerStore.getState().waterLogs).toEqual({ '2026-11-25': 500 });
  });

  it('persists food customizations, active draft and saved history through hydration', () => {
    const food = { ...SEED_FOODS[0]!, name: 'My recipe', is_modified: true };
    useTrackerStore.setState({ foods: [food] });
    useTrackerStore.getState().startWorkout('day-push');
    useTrackerStore.getState().addSet('we-push-1');
    const set = useTrackerStore.getState().activeSets[0]!;
    useTrackerStore.getState().updateSet(set.id, 40, 10);
    useTrackerStore.getState().completeSet(set.id);
    useTrackerStore.getState().endWorkout();
    const history = structuredClone(useTrackerStore.getState().workoutHistory);
    useTrackerStore.getState().startWorkout('day-pull');
    useTrackerStore.getState().addSet('we-pull-1');
    const draft = structuredClone(useTrackerStore.getState().activeSession);
    const sets = structuredClone(useTrackerStore.getState().activeSets);
    reloadTracker();
    expect(
      useTrackerStore.getState().foods.find((item) => item.id === food.id)
    ).toEqual(food);
    expect(useTrackerStore.getState().workoutHistory).toEqual(history);
    expect(useTrackerStore.getState().setHistory[0]).toMatchObject({
      weight: 40,
      reps: 10
    });
    expect(useTrackerStore.getState().activeSession).toEqual(draft);
    expect(useTrackerStore.getState().activeSets).toEqual(sets);
  });

  it.each([0, 1, 2, 3])(
    'upgrades v%s without losing custom metadata or historical data',
    (version) => {
      const seed = SEED_EXERCISES[0]!;
      const custom = {
        ...seed,
        id: 'custom-exercise',
        name: 'Custom',
        is_system: false,
        is_modified: true
      };
      const legacy = {
        ...seed,
        name: 'Edited before metadata existed'
      } as Partial<typeof seed>;
      delete legacy.is_system;
      delete legacy.is_modified;
      const raw = {
        user: { id: 'u-1', current_weight: 65 },
        exercises: [
          custom,
          legacy,
          { ...SEED_EXERCISES[1]!, is_system: true, is_modified: false }
        ],
        meals: [
          {
            id: 'old-meal',
            user_id: 'u-1',
            name: 'Lunch',
            scheduled_time: '12:00',
            description: '',
            status: 'CONSUMED'
          }
        ],
        workoutHistory: [{ id: 'historical-session' }],
        dailyWater: 250
      };
      const original = structuredClone(raw);
      const migrated = readLegacyTrackerState(
        JSON.stringify({ state: raw, version })
      );
      expect(migrated.exercises).toContainEqual(custom);
      expect(
        migrated.exercises.find((entry) => entry.id === legacy.id)
      ).toMatchObject({
        name: legacy.name,
        is_system: true,
        is_modified: true
      });
      expect(
        migrated.exercises.find((entry) => entry.id === SEED_EXERCISES[1]!.id)
      ).toMatchObject({ is_system: true, is_modified: false });
      expect(migrated.foods).toEqual(SEED_FOODS);
      expect(migrated.workoutHistory).toEqual(raw.workoutHistory);
      if (version < 2)
        expect(migrated.meals?.[0]).toMatchObject({
          template_id: 'mt-old-meal',
          date: toLocalDateKey(new Date())
        });
      if (version < 3)
        expect(migrated.waterLogs?.[toLocalDateKey(new Date())]).toBe(250);
      expect(raw).toEqual(original);
    }
  );

  it.each([0, 1, 2, 3])(
    'imports a v%s snapshot and preserves custom collections',
    (version) => {
      const data = createBackupPayload(useTrackerStore.getState()).data;
      const customExercise = {
        ...SEED_EXERCISES[0]!,
        id: 'custom-one',
        name: 'Personal exercise',
        is_system: false,
        is_modified: true
      };
      const customFood = {
        ...SEED_FOODS[0]!,
        id: 'custom-food',
        name: 'Personal meal',
        is_system: false,
        is_modified: true
      };
      data.exercises = [customExercise];
      data.foods = [customFood];
      const end = useTrackerStore.getState().endWorkout;
      importLegacyState(
        { ...data, endWorkout: 'malicious action override' },
        version
      );
      expect(useTrackerStore.getState().exercises).toContainEqual(
        customExercise
      );
      expect(useTrackerStore.getState().foods).toContainEqual(customFood);
      expect(useTrackerStore.getState().endWorkout).toBe(end);
    }
  );

  it('does not overwrite existing daily water when migrating the legacy aggregate', () => {
    const today = toLocalDateKey(new Date());
    const migrated = readLegacyTrackerState(
      JSON.stringify({
        version: 2,
        state: {
          user: useTrackerStore.getState().user,
          dailyWater: 500,
          waterLogs: { [today]: 750, '2026-01-01': 100 }
        }
      })
    );
    expect(migrated.waterLogs).toEqual({ [today]: 750, '2026-01-01': 100 });
  });

  it('reconciles Vietnam day boundaries on reload and while ensuring new meals, preserving edits', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-25T16:59:00Z'));
    const meal = {
      ...useTrackerStore.getState().meals[0]!,
      date: '2026-11-25',
      status: 'PLANNED' as const
    };
    const customized = {
      ...SEED_EXERCISES[0]!,
      name: 'My bench',
      is_modified: true
    };
    const exercises = useTrackerStore
      .getState()
      .exercises.map((item) => (item.id === customized.id ? customized : item));
    useTrackerStore.setState({
      meals: [meal],
      mealItems: [],
      exercises,
      waterLogs: {}
    });
    vi.setSystemTime(new Date('2026-11-25T17:01:00Z'));
    reloadTracker();
    expect(useTrackerStore.getState().meals[0]?.status).toBe('MISSED');
    expect(
      useTrackerStore
        .getState()
        .exercises.find((item) => item.id === customized.id)?.name
    ).toBe('My bench');
    useTrackerStore.getState().ensureMealsForDate('2026-11-26');
    const count = useTrackerStore.getState().meals.length;
    useTrackerStore.getState().ensureMealsForDate('2026-11-26');
    expect(useTrackerStore.getState().meals).toHaveLength(count);
    expect(useTrackerStore.getState().mealItems).toEqual([]);
    expect(useTrackerStore.getState().waterLogs).toEqual({});
    vi.setSystemTime(new Date('2026-11-26T17:01:00Z'));
    useTrackerStore.getState().ensureMealsForDate('2026-11-27');
    expect(
      useTrackerStore
        .getState()
        .meals.filter((item) => item.date === '2026-11-26')
        .every((item) => item.status === 'MISSED')
    ).toBe(true);
  });
});

describe('workout input consistency', () => {
  beforeEach(() =>
    useTrackerStore.setState(useTrackerStore.getInitialState(), true)
  );

  it.each([
    [40, 8.5],
    [40, -1],
    [Infinity, 8],
    [-1, 8],
    [40, NaN]
  ])('does not persist invalid weight %s / reps %s', (weight, reps) => {
    useTrackerStore.getState().startWorkout('day-push');
    useTrackerStore.getState().addSet('we-push-1');
    const original = useTrackerStore.getState().activeSets[0]!;
    useTrackerStore.getState().updateSet(original.id, weight, reps);
    expect(useTrackerStore.getState().activeSets[0]).toEqual(original);
    const saved = createBackupPayload(useTrackerStore.getState());
    expect(saved.data.activeSets[0]).toEqual(original);
  });

  it('accepts zero reps and fractional nonnegative weight without rounding', () => {
    useTrackerStore.getState().startWorkout('day-push');
    useTrackerStore.getState().addSet('we-push-1');
    const id = useTrackerStore.getState().activeSets[0]!.id;
    useTrackerStore.getState().updateSet(id, 1.25, 0);
    expect(useTrackerStore.getState().activeSets[0]).toMatchObject({
      weight: 1.25,
      reps: 0
    });
  });

  it.each([
    { planned_sets: 0 },
    { planned_sets: 2.5 },
    { rep_range_min: -1 },
    { rep_range_max: 8.5 },
    { rep_range_min: 11, rep_range_max: 10 },
    { rest_seconds: -1 },
    { rest_seconds: Infinity }
  ])(
    'rejects invalid program settings %j without changing saved configuration',
    (update) => {
      const original = useTrackerStore
        .getState()
        .workoutExercises.find((item) => item.id === 'we-push-1');
      useTrackerStore.getState().updateWorkoutExercise('we-push-1', update);
      expect(
        useTrackerStore
          .getState()
          .workoutExercises.find((item) => item.id === 'we-push-1')
      ).toEqual(original);
    }
  );

  it('adds a zero-rest plan without replacing valid zero values with defaults', () => {
    useTrackerStore.getState().addExerciseToDay('day-push', {
      exercise_id: 'ex-bench',
      planned_sets: 1,
      rep_range_min: 0,
      rep_range_max: 0,
      rest_seconds: 0
    });
    expect(useTrackerStore.getState().workoutExercises.at(-1)).toMatchObject({
      planned_sets: 1,
      rep_range_min: 0,
      rep_range_max: 0,
      rest_seconds: 0
    });
    const count = useTrackerStore.getState().workoutExercises.length;
    useTrackerStore.getState().addExerciseToDay('day-push', {
      exercise_id: 'ex-bench',
      planned_sets: 0
    });
    expect(useTrackerStore.getState().workoutExercises).toHaveLength(count);
  });

  it('ends a workout in one update, saving only completed sets once', () => {
    const get = useTrackerStore.getState;
    get().startWorkout('day-push');
    get().addSet('we-push-1');
    get().addSet('we-push-1');
    const session = get().activeSession!;
    const setId = get().activeSets[0]!.id;
    get().updateSet(setId, 40, 8);
    get().completeSet(setId);
    get().startRestTimer(90);
    const recordUpdate = vi.fn();
    const unsubscribe = useTrackerStore.subscribe(recordUpdate);
    try {
      expect(get().endWorkout()).toBe(session.id);
      expect(get().endWorkout()).toBeUndefined();
      expect(recordUpdate).toHaveBeenCalledTimes(1);
      expect(get()).toMatchObject({
        workoutHistory: [
          {
            id: session.id,
            start_time: session.start_time,
            end_time: expect.any(String),
            status: 'COMPLETED',
            total_volume: 320
          }
        ],
        setHistory: [
          { id: setId, session_id: session.id, status: 'COMPLETED' }
        ],
        activeSession: null,
        activeSets: [],
        restTimerActive: false,
        restTimerEndsAt: null
      });
    } finally {
      unsubscribe();
    }
  });

  it.each([false, true])(
    'closes a draft with no completed sets without adding history (planned set: %s)',
    (addPlannedSet) => {
      const get = useTrackerStore.getState;
      get().startWorkout('day-push');
      if (addPlannedSet) get().addSet('we-push-1');
      get().startRestTimer(90);
      expect(get().endWorkout()).toBeUndefined();
      expect(get()).toMatchObject({
        workoutHistory: [],
        setHistory: [],
        activeSession: null,
        activeSets: [],
        restTimerActive: false,
        restTimerEndsAt: null
      });
    }
  );

  it('cannot start a timer or complete a set while reviewing a legacy workout', () => {
    useTrackerStore.getState().startWorkout('day-push');
    useTrackerStore.getState().addSet('we-push-1');
    const id = useTrackerStore.getState().activeSets[0]!.id;
    const session = useTrackerStore.getState().activeSession!;
    useTrackerStore.setState({
      activeSession: {
        ...session,
        status: 'REVIEWING',
        end_time: session.start_time
      }
    });
    useTrackerStore.getState().completeSet(id);
    useTrackerStore.getState().startRestTimer(90);
    expect(useTrackerStore.getState().activeSets[0]?.status).toBe('PLANNED');
    expect(useTrackerStore.getState().restTimerActive).toBe(false);
    expect(useTrackerStore.getState().restTimerEndsAt).toBeNull();
  });

  it('finishes a restored review once and preserves the recorded end time', () => {
    const get = useTrackerStore.getState;
    get().startWorkout('day-push');
    useTrackerStore.setState({
      activeSession: {
        ...get().activeSession!,
        start_time: '2026-12-08T16:55:00.000Z'
      }
    });
    get().addSet('we-push-1');
    const id = get().activeSets[0]!.id;
    get().updateSet(id, 45, 8);
    get().completeSet(id);
    get().stopRestTimer();
    get().addSet('we-push-1');
    const session = get().activeSession!;
    const endTime = '2026-12-08T17:10:00.000Z';
    useTrackerStore.setState({
      activeSession: {
        ...session,
        status: 'REVIEWING',
        end_time: endTime,
        total_volume: 360
      }
    });
    reloadTracker();
    const reviewed = get().activeSets;

    get().uncompleteSet(id);
    get().updateSet(id, 95, 12);
    get().duplicateSet(id);
    get().removeSet(id);
    get().addSet('we-push-1');
    expect(get().activeSets).toEqual(reviewed);
    expect(get().endWorkout()).toBe(session.id);
    expect(get().endWorkout()).toBeUndefined();
    expect(get().workoutHistory).toMatchObject([
      {
        id: session.id,
        status: 'COMPLETED',
        start_time: session.start_time,
        end_time: endTime,
        total_volume: 360
      }
    ]);
    expect(get().setHistory).toEqual([reviewed[0]]);
    expect(get().activeSession).toBeNull();
  });

  it('rejects invalid timer durations and treats zero rest as no timer', () => {
    useTrackerStore.getState().startRestTimer(90);
    expect(useTrackerStore.getState().restTimerActive).toBe(false);
    useTrackerStore.getState().startWorkout('day-push');
    for (const seconds of [-1, Infinity, NaN, Number.MAX_VALUE]) {
      useTrackerStore.getState().startRestTimer(seconds);
      expect(useTrackerStore.getState().restTimerActive).toBe(false);
    }
    useTrackerStore.getState().startRestTimer(30);
    expect(useTrackerStore.getState().restTimerActive).toBe(true);
    useTrackerStore.getState().startRestTimer(0);
    expect(useTrackerStore.getState()).toMatchObject({
      restTimerActive: false,
      restTimerEndsAt: null,
      restTimerSeconds: 0
    });
  });
});
