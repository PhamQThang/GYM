import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { calculatePersonalRecords, toLocalDateKey } from './analytics';
import { useAppStore } from './store';
import { EXERCISE_CATALOG, SEED_EXERCISES, SEED_FOODS } from './seed';
import { getProgressionSuggestion } from './workout-progression';
import { getActiveWorkoutProgram, getProgramDays, getSessionExerciseId, getSuggestedWorkoutDays, getWorkoutFallbackExercise } from './workout-plans';

vi.hoisted(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
    clear: () => values.clear(),
  });
  vi.stubGlobal('window', { localStorage: globalThis.localStorage });
});

describe('personal workout plans', () => {
  const get = useAppStore.getState;
  const fields = { name: 'Push cá nhân', day_of_week: 1, focus: 'Ngực', notes: 'Khởi động' };
  const planSlot = (id: string) => get().workoutExercises.find(exercise => exercise.id === id)!;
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
  const save = () => {
    get().endWorkout();
    get().saveWorkout();
  };
  const nextDays = (now = new Date()) => {
    const state = get();
    return getSuggestedWorkoutDays(getActiveWorkoutProgram(state.programs, state.activeProgramId), state, now)
      .map(day => day.id);
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-07T06:00:00Z'));
    useAppStore.setState(useAppStore.getInitialState(), true);
  });
  afterEach(() => vi.useRealTimers());

  it('creates, clones, renames and selects independent plans across reloads (KH1)', async () => {
    start('we-push-1');
    record();
    save();
    get().updateWorkoutExercise('we-push-1', { progression_increment_kg: 2.5 });

    const blankId = get().createWorkoutProgram('Tập ở nhà')!;
    expect(getProgramDays(get().workoutDays, blankId)).toEqual([]);
    const copyId = get().createWorkoutProgram('Lịch cá nhân', 'prog-hyp-5x')!;
    const copyDays = getProgramDays(get().workoutDays, copyId);
    const firstDay = copyDays[0]!;
    const firstSlot = get().workoutExercises.find(exercise => exercise.workout_day_id === firstDay.id)!;
    expect(firstDay.id).not.toBe('day-push');
    expect(firstSlot.id).not.toBe('we-push-1');
    expect(firstSlot).toMatchObject({ progression_increment_kg: 2.5, planned_sets: 4, rep_range_max: 10, rest_seconds: 90 });
    expect(get().workoutHistory.map(session => session.workout_day_id)).toEqual(['day-push']);

    get().renameWorkoutProgram(copyId, 'Lịch Push Pull Legs');
    get().selectWorkoutProgram(copyId);
    await useAppStore.persist.rehydrate();
    expect(getActiveWorkoutProgram(get().programs, get().activeProgramId)?.name).toBe('Lịch Push Pull Legs');
    expect(get().activeProgramId).toBe(copyId);
    expect(getProgramDays(get().workoutDays, copyId)).toEqual(copyDays);
  });

  it('removes an unused draft and archives a used plan with all day and set references (KH2)', () => {
    const draft = get().createWorkoutProgram('Nháp')!;
    get().addWorkoutDay(draft, fields);
    const draftDay = getProgramDays(get().workoutDays, draft)[0]!;
    get().addExerciseToDay(draftDay.id, { exercise_id: 'ex-bench' });
    get().removeWorkoutProgram(draft);
    expect(get().programs.some(program => program.id === draft)).toBe(false);
    expect(get().workoutExercises.some(exercise => exercise.workout_day_id === draftDay.id)).toBe(false);

    const used = get().createWorkoutProgram('Đã dùng')!;
    get().addWorkoutDay(used, fields);
    const usedDay = getProgramDays(get().workoutDays, used)[0]!;
    get().addExerciseToDay(usedDay.id, { exercise_id: 'ex-bench', planned_sets: 1 });
    const slot = get().workoutExercises.find(exercise => exercise.workout_day_id === usedDay.id)!;
    get().selectWorkoutProgram(used);
    start(slot.id);
    record();
    save();
    get().removeWorkoutProgram(used);
    expect(get().programs.find(program => program.id === used)?.is_archived).toBe(true);
    expect(getActiveWorkoutProgram(get().programs, get().activeProgramId)?.id).toBe('prog-hyp-5x');
    expect(get().setHistory[0]?.workout_exercise_id).toBe(slot.id);
    expect(get().workoutHistory[0]?.workout_day_name).toBe(fields.name);
    get().restoreWorkoutProgram(used);
    get().selectWorkoutProgram(used);
    expect(getActiveWorkoutProgram(get().programs, get().activeProgramId)?.id).toBe(used);
  });

  it('edits and reorders days while preserving names in legacy history (KH3)', () => {
    start('we-push-1');
    record();
    save();
    useAppStore.setState({ workoutHistory: get().workoutHistory.map(session => ({ ...session, workout_day_name: undefined })) });
    const oldName = get().workoutDays.find(day => day.id === 'day-push')!.name;
    get().updateWorkoutDay('day-push', fields);
    get().cloneWorkoutDay('day-push');
    const copy = getProgramDays(get().workoutDays, 'prog-hyp-5x').at(-1)!;
    const copyExercises = get().workoutExercises.filter(exercise => exercise.workout_day_id === copy.id);
    expect(copy).toMatchObject({ name: 'Push cá nhân (bản sao)', notes: fields.notes });
    expect(copyExercises).toHaveLength(6);
    expect(copyExercises[0]?.id).not.toBe('we-push-1');
    expect(get().workoutHistory[0]?.workout_day_name).toBe(oldName);

    get().moveWorkoutDay('day-push', 1);
    expect(getProgramDays(get().workoutDays, 'prog-hyp-5x')[1]?.id).toBe('day-push');
    get().setWorkoutDayArchived('day-push', true);
    expect(getProgramDays(get().workoutDays, 'prog-hyp-5x').some(day => day.id === 'day-push')).toBe(false);
    get().setWorkoutDayArchived('day-push', false);
    expect(getProgramDays(get().workoutDays, 'prog-hyp-5x').some(day => day.id === 'day-push')).toBe(true);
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
    start(get().workoutExercises.find(exercise => exercise.workout_day_id === 'day-lower')!.id);
    record();
    save();
    expect(nextDays()).toEqual(['day-push']);
  });

  it('moves just one weekly occurrence and restores it on cancellation (KH4)', async () => {
    const monday = new Date('2026-12-07T06:00:00Z');
    const tuesday = new Date('2026-12-08T06:00:00Z');
    const followingMonday = new Date('2026-12-14T06:00:00Z');
    expect(get().rescheduleWorkoutDay({ workout_day_id: 'day-push', from_date: '2026-12-07', to_date: '2026-12-08' })).toBe(true);
    expect(get().rescheduleWorkoutDay({ workout_day_id: 'day-push', from_date: '2026-12-08', to_date: '2026-12-09' })).toBe(false);
    await useAppStore.persist.rehydrate();
    expect(nextDays(monday)).toEqual([]);
    expect(nextDays(tuesday)).toEqual(['day-push', 'day-pull']);
    expect(nextDays(followingMonday)).toEqual(['day-push']);
    get().cancelWorkoutReschedule('day-push', '2026-12-07');
    expect(nextDays(monday)).toEqual(['day-push']);
    expect(nextDays(tuesday)).toEqual(['day-pull']);
  });

  it('keeps substitutions through reload, records the real exercise and keeps both progressions separate (KH5)', async () => {
    const slotId = 'we-push-1';
    get().updateWorkoutExercise(slotId, { planned_sets: 3, rep_range_max: 12, progression_increment_kg: 2.5 });
    start(slotId);
    record(30);
    save();
    vi.setSystemTime(new Date('2026-12-08T06:00:00Z'));
    const slot = start(slotId);
    get().substituteWorkoutExercise(slotId, 'ex-bench');
    expect(get().activeSets.map(set => [set.exercise_id, set.weight, set.reps])).toEqual(Array.from({ length: 3 }, () => ['ex-bench', 0, 12]));
    await useAppStore.persist.rehydrate();
    expect(getSessionExerciseId(get().activeSession!, slot)).toBe('ex-bench');
    get().loadPlannedSets(slot);
    expect(get().activeSets).toHaveLength(3);

    record(45);
    const sets = get().activeSets;
    get().substituteWorkoutExercise(slotId, slot.exercise_id);
    expect(get().activeSets).toBe(sets);
    save();
    const state = get();
    expect(calculatePersonalRecords(state.setHistory, state.workoutHistory, state.workoutExercises, state.exercises)
      .map(pr => [pr.exerciseId, pr.bestSet.weight])).toEqual([['ex-bench', 45], [slot.exercise_id, 30]]);
    expect(planSlot(slotId).exercise_id).toBe(slot.exercise_id);

    start(slotId);
    expect(getProgressionSuggestion(slot, get())?.weight).toBe(32.5);
    get().substituteWorkoutExercise(slotId, 'ex-bench');
    expect(get().activeSets.map(set => set.weight)).toEqual([45, 45, 45]);
    expect(getProgressionSuggestion(slot, get())?.weight).toBe(47.5);
    get().substituteWorkoutExercise(slotId, slot.exercise_id);
    expect(get().activeSets.map(set => set.weight)).toEqual([30, 30, 30]);
  });

  it('saves, copies, uses and clears a fallback without changing the original exercise (KH8)', async () => {
    const slotId = 'we-push-1';
    const fallbackId = 'ex-pec-deck';
    const originalId = planSlot(slotId).exercise_id;
    get().updateWorkoutExercise(slotId, { fallback_exercise_id: fallbackId });
    await useAppStore.persist.rehydrate();
    expect(planSlot(slotId).fallback_exercise_id).toBe(fallbackId);

    get().cloneWorkoutDay('day-push');
    const copiedProgram = get().createWorkoutProgram('Bản sao', 'prog-hyp-5x')!;
    const copiedDays = getProgramDays(get().workoutDays, copiedProgram);
    const slotsWithFallback = get().workoutExercises.filter(slot => slot.fallback_exercise_id === fallbackId);
    expect(slotsWithFallback).toHaveLength(4);
    expect(slotsWithFallback.filter(slot => copiedDays.some(day => day.id === slot.workout_day_id))).toHaveLength(2);

    const slot = start(slotId);
    const fallback = getWorkoutFallbackExercise(slot, get().exercises)!;
    get().substituteWorkoutExercise(slot.id, fallback.id);
    expect(get().activeSets).toHaveLength(slot.planned_sets);
    expect(get().activeSets.every(set => set.exercise_id === fallbackId && set.reps === slot.rep_range_max)).toBe(true);
    await useAppStore.persist.rehydrate();
    expect(getSessionExerciseId(get().activeSession!, slot)).toBe(fallbackId);
    record();
    save();
    expect(get().setHistory.map(set => set.exercise_id)).toEqual(Array(slot.planned_sets).fill(fallbackId));
    expect(planSlot(slotId)).toMatchObject({ exercise_id: originalId, fallback_exercise_id: fallbackId });

    get().updateWorkoutExercise(slotId, { fallback_exercise_id: undefined });
    expect(planSlot(slotId).fallback_exercise_id).toBeUndefined();
  });

  it('rejects invalid fallbacks and keeps existing settings after an exercise is hidden (KH8)', () => {
    const slotId = 'we-push-1';
    const fallbackId = 'ex-bench';
    get().updateWorkoutExercise(slotId, { fallback_exercise_id: fallbackId });
    get().hideExercise(fallbackId);
    expect(getWorkoutFallbackExercise(planSlot(slotId), get().exercises)).toBeUndefined();
    get().updateWorkoutExercise(slotId, { planned_sets: 5 });
    expect(planSlot(slotId)).toMatchObject({ planned_sets: 5, fallback_exercise_id: fallbackId });

    get().updateWorkoutExercise(slotId, { fallback_exercise_id: planSlot(slotId).exercise_id });
    get().updateWorkoutExercise(slotId, { fallback_exercise_id: 'missing-exercise' });
    get().updateWorkoutExercise('we-push-3', { fallback_exercise_id: fallbackId });
    expect(planSlot(slotId).fallback_exercise_id).toBe(fallbackId);
    expect(planSlot('we-push-3').fallback_exercise_id).toBeUndefined();
  });

  it('updates legacy exercise names on reload and import while keeping history and custom names (KH9)', async () => {
    start('we-push-1');
    record(30);
    save();
    const legacyName = 'Đẩy Ngực Dốc Lên (Máy Smith)';
    const legacyExercises = get().exercises.map(exercise => exercise.id === 'ex-incline-smith'
      ? { ...exercise, name: legacyName, is_modified: true, is_active: false }
      : exercise);
    const custom = { ...legacyExercises[0]!, id: 'ex-custom-my-exercise', name: 'Bài riêng của tôi', is_custom: true, is_system: false, is_modified: true };
    const setHistory = get().setHistory;
    const partialize = useAppStore.persist.getOptions().partialize!;
    localStorage.setItem('pulse-kinetic-storage', JSON.stringify({
      version: 4, state: { ...partialize(get()), exercises: [...legacyExercises, custom] },
    }));
    await useAppStore.persist.rehydrate();
    expect(get().exercises.find(exercise => exercise.id === 'ex-incline-smith')).toMatchObject({
      name: 'Smith Machine Incline Bench Press', is_modified: true, is_active: false,
    });
    expect(get().exercises).toContainEqual(custom);
    expect(get().setHistory).toEqual(setHistory);
    expect(calculatePersonalRecords(get().setHistory, get().workoutHistory, get().workoutExercises, get().exercises)[0])
      .toMatchObject({ exerciseId: 'ex-incline-smith', exerciseName: 'Smith Machine Incline Bench Press' });

    get().importState({ exercises: [...legacyExercises, custom] });
    expect(get().exercises.find(exercise => exercise.id === 'ex-incline-smith')?.name).toBe('Smith Machine Incline Bench Press');
    expect(get().exercises).toContainEqual(custom);
  });

  it('merges the expanded catalog into old tracker data and persists new plan references (KH10)', async () => {
    const importedId = 'ex-freedb-Incline_Dumbbell_Press';
    const custom = { ...SEED_EXERCISES[0]!, id: 'ex-custom-old', name: 'My custom press', is_custom: true, is_system: false };
    const oldExercises = [...SEED_EXERCISES, custom];
    const partialize = useAppStore.persist.getOptions().partialize!;
    localStorage.setItem('pulse-kinetic-storage', JSON.stringify({
      version: 4, state: { ...partialize(get()), exercises: oldExercises },
    }));
    await useAppStore.persist.rehydrate();
    expect(get().exercises).toHaveLength(EXERCISE_CATALOG.length + 1);
    expect(get().exercises).toContainEqual(custom);

    get().importState({ exercises: oldExercises });
    expect(get().exercises).toHaveLength(EXERCISE_CATALOG.length + 1);
    get().addExerciseToDay('day-push', { exercise_id: importedId });
    get().updateWorkoutExercise('we-push-1', { fallback_exercise_id: importedId });
    await useAppStore.persist.rehydrate();
    expect(get().workoutExercises).toContainEqual(expect.objectContaining({ workout_day_id: 'day-push', exercise_id: importedId }));
    expect(planSlot('we-push-1').fallback_exercise_id).toBe(importedId);
    start('we-push-1');
    get().substituteWorkoutExercise('we-push-1', importedId);
    expect(get().activeSets[0]?.exercise_id).toBe(importedId);
  });
});

describe('personal workout progression', () => {
  const exerciseId = 'we-push-1';
  const getState = useAppStore.getState;
  const planFor = (id: string) => getState().workoutExercises.find(plan => plan.id === id)!;
  const openWorkout = (id = exerciseId) => {
    const plan = planFor(id);
    getState().startWorkout(plan.workout_day_id);
    getState().loadPlannedSets(plan);
  };
  const logSets = (reps: number[], weights = reps.map(() => 30)) => {
    getState().activeSets.slice(0, reps.length).forEach((set, index) => {
      getState().updateSet(set.id, weights[index]!, reps[index]!);
      getState().completeSet(set.id);
    });
  };
  const saveWorkout = () => {
    getState().endWorkout();
    getState().saveWorkout();
  };
  const suggestion = () => getProgressionSuggestion(planFor(exerciseId), getState());

  beforeEach(() => {
    useAppStore.setState(useAppStore.getInitialState(), true);
    getState().updateWorkoutExercise(exerciseId, {
      planned_sets: 3, rep_range_min: 8, rep_range_max: 12, progression_increment_kg: 2.5,
    });
  });

  it('persists a valid increment, rejects invalid increments, and allows clearing it (TC1)', async () => {
    for (const increment of [0, -1, 2.555, Infinity]) {
      getState().updateWorkoutExercise(exerciseId, { progression_increment_kg: increment });
      expect(planFor(exerciseId).progression_increment_kg).toBe(2.5);
    }
    await useAppStore.persist.rehydrate();
    expect(planFor(exerciseId).progression_increment_kg).toBe(2.5);
    getState().updateWorkoutExercise(exerciseId, { progression_increment_kg: undefined });
    await useAppStore.persist.rehydrate();
    expect(planFor(exerciseId).progression_increment_kg).toBeUndefined();
  });

  it('keeps the prefill until accepted, then applies once to the planned sets and survives reload (TC2, TC6)', async () => {
    openWorkout();
    logSets([12, 12, 12]);
    saveWorkout();
    openWorkout();
    getState().addSet(exerciseId);
    getState().loadPlannedSets(planFor('we-push-2'));

    const { activeSets, setHistory, workoutHistory, workoutExercises } = getState();
    expect(activeSets.slice(0, 3).map(({ weight, reps }) => [weight, reps])).toEqual([[30, 12], [30, 12], [30, 12]]);
    expect(suggestion()).toMatchObject({ increaseWeight: true, weight: 32.5, sets: [{ reps: 8 }, { reps: 8 }, { reps: 8 }] });

    getState().applyProgressionSuggestion(exerciseId);
    const updatedSets = getState().activeSets;
    expect(updatedSets.slice(0, 3).map(({ weight, reps }) => [weight, reps])).toEqual([[32.5, 8], [32.5, 8], [32.5, 8]]);
    expect(updatedSets.slice(3)).toEqual(activeSets.slice(3));
    expect(getState()).toMatchObject({ setHistory, workoutHistory, workoutExercises });
    expect(suggestion()).toBeNull();
    getState().applyProgressionSuggestion(exerciseId);
    expect(getState().activeSets).toBe(updatedSets);

    await useAppStore.persist.rehydrate();
    getState().loadPlannedSets(planFor(exerciseId));
    expect(getState().activeSets).toEqual(updatedSets);
    expect(suggestion()).toBeNull();
  });

  it('increases only reps that are below the upper bound without increasing weight (TC3)', () => {
    openWorkout();
    logSets([12, 11, 10]);
    saveWorkout();
    openWorkout();
    expect(suggestion()).toMatchObject({ increaseWeight: false, weight: 30, sets: [{ reps: 12 }, { reps: 12 }, { reps: 11 }] });
    getState().applyProgressionSuggestion(exerciseId);
    expect(getState().activeSets.map(({ weight, reps }) => [weight, reps])).toEqual([[30, 12], [30, 12], [30, 11]]);
  });

  it('requires history and remains disabled when the increment is cleared (TC4)', () => {
    openWorkout();
    expect(suggestion()).toBeNull();
    logSets([12, 12, 12]);
    saveWorkout();
    getState().updateWorkoutExercise(exerciseId, { progression_increment_kg: undefined });
    openWorkout();
    expect(suggestion()).toBeNull();
  });

  it.each([
    { label: 'missing sets', reps: [12, 12], weights: [30, 30] },
    { label: 'a set below the rep floor', reps: [7, 12, 12], weights: [30, 30, 30] },
    { label: 'mixed weights', reps: [12, 12, 12], weights: [30, 32.5, 30] },
    { label: 'zero load', reps: [12, 12, 12], weights: [0, 0, 0] },
    { label: 'no completed sets for this slot', reps: [], weights: [] },
  ])('uses the latest session even with $label (TC4)', ({ reps, weights }) => {
    openWorkout();
    logSets([12, 12, 12]);
    saveWorkout();
    openWorkout();
    logSets(reps, weights);
    saveWorkout();
    openWorkout();
    expect(suggestion()).toBeNull();
  });

  it('isolates the slot when the same exercise is assigned on a second day (TC5)', () => {
    getState().addExerciseToDay('day-pull', { exercise_id: planFor(exerciseId).exercise_id });
    const otherPlan = getState().workoutExercises.find(plan => plan.workout_day_id === 'day-pull'
      && plan.exercise_id === planFor(exerciseId).exercise_id)!;
    openWorkout(otherPlan.id);
    logSets([12, 12, 12]);
    saveWorkout();
    openWorkout();
    expect(suggestion()).toBeNull();
  });

  it.each(['add', 'duplicate'])('counts a deleted planned set as missing after %s (TC5)', (action) => {
    openWorkout();
    getState().removeSet(getState().activeSets[1]!.id);
    if (action === 'add') getState().addSet(exerciseId);
    else getState().duplicateSet(getState().activeSets[0]!.id);
    logSets([12, 12, 12]);
    saveWorkout();
    expect(getState().setHistory[2]?.is_extra).toBe(true);
    openWorkout();
    expect(suggestion()).toBeNull();
  });

  it.each(['complete', 'remove'])('blocks application after a planned set was affected by %s (TC7)', (action) => {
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
  });
});


// Mock crypto.randomUUID for Vitest/jsdom environment if it doesn't exist
if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.randomUUID) {
  Object.defineProperty(globalThis, 'crypto', {
    value: {
      randomUUID: () => 'mock-uuid-' + Math.random().toString(36).substring(2),
    },
    writable: true,
  });
}

describe('useAppStore mutations', () => {
  vi.stubGlobal('crypto', {
    randomUUID: () => 'uuid-' + Math.random().toString(36).substring(2),
  });

  beforeEach(() => {
    useAppStore.setState(useAppStore.getInitialState(), true);
    // Reset store before each test
    useAppStore.setState({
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
      exercises: [],
    });
  });

  describe('ID generation & Session creation', () => {
    it('sets up a new session with empty loaded_planned_exercises', () => {
      useAppStore.getState().startWorkout('wd-1');
      const session = useAppStore.getState().activeSession;
      expect(session).not.toBeNull();
      expect(session?.loaded_planned_exercises).toEqual([]);
      expect(typeof session?.id).toBe('string');
      expect(session?.id.length).toBeGreaterThan(10);
    });
  });

  describe('loadPlannedSets duplicate protection', () => {
    it('loads planned sets once and prevents respawning upon consecutive calls', () => {
      useAppStore.getState().startWorkout('wd-1');
      const we = useAppStore.getState().workoutExercises[0];
      if (!we) return;
      
      // Load first time
      useAppStore.getState().loadPlannedSets(we);
      const session = useAppStore.getState().activeSession;
      let activeSets = useAppStore.getState().activeSets;
      
      expect(activeSets.length).toBe(3);
      expect(session?.loaded_planned_exercises).toContain('we-1');
      
      // Delete all active sets manually (simulating user intention)
      useAppStore.setState({ activeSets: [] });
      
      // Try to load again
      useAppStore.getState().loadPlannedSets(we);
      activeSets = useAppStore.getState().activeSets;
      
      // MUST remain 0, because it was already loaded
      expect(activeSets.length).toBe(0);
    });
  });

  describe('set_number contiguous renumbering', () => {
    it('renumbers sets properly after delete and duplicate', () => {
      useAppStore.getState().startWorkout('wd-1');
      const weId = 'we-1';
      
      // Manually add 3 sets
      useAppStore.getState().addSet(weId);
      useAppStore.getState().addSet(weId);
      useAppStore.getState().addSet(weId);
      
      let sets = useAppStore.getState().activeSets;
      expect(sets.length).toBe(3);
      expect(sets.map(s => s.set_number)).toEqual([1, 2, 3]);
      
      // Delete set 2
      const set2Id = sets[1]?.id;
      if (!set2Id) return;
      useAppStore.getState().removeSet(set2Id);
      
      sets = useAppStore.getState().activeSets;
      expect(sets.length).toBe(2);
      // It should renumber "1, 3" to "1, 2"
      expect(sets.map(s => s.set_number)).toEqual([1, 2]);
      
      // Duplicate set 1
      const set1Id = sets[0]?.id;
      if (!set1Id) return;
      useAppStore.getState().duplicateSet(set1Id);
      
      sets = useAppStore.getState().activeSets;
      expect(sets.length).toBe(3);
      // New set is appended, so numbering is 1, 2, 3
      expect(sets.map(s => s.set_number)).toEqual([1, 2, 3]);
    });
  });

  describe('Nutrition R-01: historical dates', () => {
    it('historical water logs properly', () => {
      // Use local date key for today just to be sure we are not conflicting
      useAppStore.setState({ waterLogs: {} });
      
      const historicalDate = '2026-09-10';
      useAppStore.getState().addWater(500, historicalDate);
      expect(useAppStore.getState().waterLogs[historicalDate]).toBe(500);
      
      useAppStore.getState().addWater(250, historicalDate);
      expect(useAppStore.getState().waterLogs[historicalDate]).toBe(750);
      
      // Ensure it doesn't affect today or another date
      expect(useAppStore.getState().waterLogs['2026-09-11']).toBeUndefined();
    });

    it('historical meal and today behaviour logs properly', () => {
      useAppStore.setState({ mealItems: [] });
      const historicalDate = '2026-09-10';
      
      useAppStore.getState().logMealItem('meal-1', {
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
      }, historicalDate);
      
      const items = useAppStore.getState().mealItems;
      expect(items.length).toBe(1);
      expect(items[0]?.meal_id).toBe('meal-1');
      expect(items[0]?.logged_at).toBe('2026-09-10T05:00:00.000Z');
      
      // Test today behavior
      // Note: testing today requires us to match the todayKey generated by toLocalDateKey(new Date())
      const todayKey = toLocalDateKey(new Date());
      
      useAppStore.getState().logMealItem('meal-2', {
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
      }, todayKey);
      
      const items2 = useAppStore.getState().mealItems;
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
      expect(useAppStore.getState().user.soundEnabled).not.toBe(false);
      
      useAppStore.getState().updateUser({ soundEnabled: false });
      expect(useAppStore.getState().user.soundEnabled).toBe(false);

      useAppStore.getState().updateUser({ soundEnabled: true });
      expect(useAppStore.getState().user.soundEnabled).toBe(true);
    });
  });
});

describe('persistence and migration regressions', () => {
  beforeEach(() => {
    localStorage.clear();
    useAppStore.setState(useAppStore.getInitialState(), true);
  });

  afterEach(() => vi.useRealTimers());

  it('starts a workout for the current user and resets an active workout completely', () => {
    useAppStore.getState().updateUser({ id: 'different-user' });
    useAppStore.getState().startWorkout('day-push');
    expect(useAppStore.getState().activeSession?.user_id).toBe('different-user');
    useAppStore.getState().addSet('we-push-1');
    useAppStore.getState().startRestTimer(120);
    useAppStore.getState().resetApp();
    expect(useAppStore.getState()).toMatchObject({
      activeSession: null, activeSets: [], restTimerActive: false,
      restTimerEndsAt: null, restTimerSeconds: 90,
    });
  });

  it('ignores imported action names and inherited data properties', () => {
    const reset = useAppStore.getState().resetApp;
    const candidate = JSON.parse('{"resetApp":null,"saveWorkout":"injected","waterLogs":{"2026-11-25":500}}');
    useAppStore.getState().importState(candidate);
    expect(useAppStore.getState().resetApp).toBe(reset);
    expect(typeof useAppStore.getState().saveWorkout).toBe('function');
    expect(useAppStore.getState().waterLogs).toEqual({ '2026-11-25': 500 });
    useAppStore.getState().importState(Object.create({ waterLogs: {} }));
    expect(useAppStore.getState().waterLogs).toEqual({ '2026-11-25': 500 });
  });

  it('persists food customizations, active draft and saved history through hydration', async () => {
    const food = { ...SEED_FOODS[0]!, name: 'My recipe', is_modified: true };
    useAppStore.setState({ foods: [food] });
    useAppStore.getState().startWorkout('day-push');
    useAppStore.getState().addSet('we-push-1');
    const set = useAppStore.getState().activeSets[0]!;
    useAppStore.getState().updateSet(set.id, 40, 10);
    useAppStore.getState().completeSet(set.id);
    useAppStore.getState().endWorkout();
    useAppStore.getState().saveWorkout();
    const history = structuredClone(useAppStore.getState().workoutHistory);
    useAppStore.getState().startWorkout('day-pull');
    useAppStore.getState().addSet('we-pull-1');
    const draft = structuredClone(useAppStore.getState().activeSession);
    const sets = structuredClone(useAppStore.getState().activeSets);
    const saved = localStorage.getItem('pulse-kinetic-storage')!;
    useAppStore.getState().resetApp();
    localStorage.setItem('pulse-kinetic-storage', saved);
    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().foods.find(item => item.id === food.id)).toEqual(food);
    expect(useAppStore.getState().workoutHistory).toEqual(history);
    expect(useAppStore.getState().setHistory[0]).toMatchObject({ weight: 40, reps: 10 });
    expect(useAppStore.getState().activeSession).toEqual(draft);
    expect(useAppStore.getState().activeSets).toEqual(sets);
  });

  it.each([0, 1, 2, 3])('upgrades v%s without losing custom metadata or historical data', async version => {
    const seed = SEED_EXERCISES[0]!;
    const custom = { ...seed, id: 'custom-exercise', name: 'Custom', is_system: false, is_modified: true };
    const legacy = { ...seed, name: 'Edited before metadata existed' } as Partial<typeof seed>;
    delete legacy.is_system;
    delete legacy.is_modified;
    const raw = {
      user: { id: 'u-1', current_weight: 65 },
      exercises: [custom, legacy, { ...SEED_EXERCISES[1]!, is_system: true, is_modified: false }],
      meals: [{ id: 'old-meal', user_id: 'u-1', name: 'Lunch', scheduled_time: '12:00', description: '', status: 'CONSUMED' }],
      workoutHistory: [{ id: 'historical-session' }], dailyWater: 250,
    };
    const original = structuredClone(raw);
    const migrated = await useAppStore.persist.getOptions().migrate!(raw, version);
    expect(migrated.exercises?.[0]).toEqual(custom);
    expect(migrated.exercises?.[1]).toMatchObject({ name: legacy.name, is_system: true, is_modified: true });
    expect(migrated.exercises?.[2]).toMatchObject({ is_system: true, is_modified: false });
    expect(migrated.foods).toEqual(SEED_FOODS);
    expect(migrated.workoutHistory).toEqual(raw.workoutHistory);
    if (version < 2) expect(migrated.meals?.[0]).toMatchObject({ template_id: 'mt-old-meal', date: toLocalDateKey(new Date()) });
    if (version < 3) expect(migrated.waterLogs?.[toLocalDateKey(new Date())]).toBe(250);
    expect(raw).toEqual(original);
  });

  it.each([0, 1, 2, 3])('hydrates a v%s snapshot, writes v4 and preserves custom collections', async version => {
    const partialize = useAppStore.persist.getOptions().partialize!;
    const data = partialize(useAppStore.getState());
    const customExercise = { ...SEED_EXERCISES[0]!, id: 'custom-one', name: 'Personal exercise', is_system: false, is_modified: true };
    const customFood = { ...SEED_FOODS[0]!, id: 'custom-food', name: 'Personal meal', is_system: false, is_modified: true };
    data.exercises = [customExercise];
    data.foods = [customFood];
    const reset = useAppStore.getState().resetApp;
    localStorage.setItem('pulse-kinetic-storage', JSON.stringify({
      version, state: { ...data, resetApp: 'malicious action override' },
    }));
    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().exercises).toContainEqual(customExercise);
    expect(useAppStore.getState().foods).toContainEqual(customFood);
    expect(useAppStore.getState().resetApp).toBe(reset);
    expect(JSON.parse(localStorage.getItem('pulse-kinetic-storage')!).version).toBe(4);
  });

  it('does not overwrite existing daily water when migrating the legacy aggregate', async () => {
    const today = toLocalDateKey(new Date());
    const migrated = await useAppStore.persist.getOptions().migrate!({
      dailyWater: 500, waterLogs: { [today]: 750, '2026-01-01': 100 },
    }, 2);
    expect(migrated.waterLogs).toEqual({ [today]: 750, '2026-01-01': 100 });
  });

  it('reconciles Vietnam day boundaries on reload and while ensuring new meals, preserving edits', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-25T16:59:00Z'));
    const meal = { ...useAppStore.getState().meals[0]!, date: '2026-11-25', status: 'PLANNED' as const };
    const customized = { ...SEED_EXERCISES[0]!, name: 'My bench', is_modified: true };
    useAppStore.setState({ meals: [meal], mealItems: [], exercises: [customized], waterLogs: {} });
    vi.setSystemTime(new Date('2026-11-25T17:01:00Z'));
    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().meals[0]?.status).toBe('MISSED');
    expect(useAppStore.getState().exercises.find(item => item.id === customized.id)?.name).toBe('My bench');
    useAppStore.getState().ensureMealsForDate('2026-11-26');
    const count = useAppStore.getState().meals.length;
    useAppStore.getState().ensureMealsForDate('2026-11-26');
    expect(useAppStore.getState().meals).toHaveLength(count);
    expect(useAppStore.getState().mealItems).toEqual([]);
    expect(useAppStore.getState().waterLogs).toEqual({});
    vi.setSystemTime(new Date('2026-11-26T17:01:00Z'));
    useAppStore.getState().ensureMealsForDate('2026-11-27');
    expect(useAppStore.getState().meals.filter(item => item.date === '2026-11-26').every(item => item.status === 'MISSED')).toBe(true);
  });
});

describe('workout input consistency', () => {
  beforeEach(() => useAppStore.setState(useAppStore.getInitialState(), true));

  it.each([[40, 8.5], [40, -1], [Infinity, 8], [-1, 8], [40, NaN]])(
    'does not persist invalid weight %s / reps %s', (weight, reps) => {
      useAppStore.getState().startWorkout('day-push');
      useAppStore.getState().addSet('we-push-1');
      const original = useAppStore.getState().activeSets[0]!;
      useAppStore.getState().updateSet(original.id, weight, reps);
      expect(useAppStore.getState().activeSets[0]).toEqual(original);
      const saved = JSON.parse(localStorage.getItem('pulse-kinetic-storage')!);
      expect(saved.state.activeSets[0]).toEqual(original);
    },
  );

  it('accepts zero reps and fractional nonnegative weight without rounding', () => {
    useAppStore.getState().startWorkout('day-push');
    useAppStore.getState().addSet('we-push-1');
    const id = useAppStore.getState().activeSets[0]!.id;
    useAppStore.getState().updateSet(id, 1.25, 0);
    expect(useAppStore.getState().activeSets[0]).toMatchObject({ weight: 1.25, reps: 0 });
  });

  it.each([
    { planned_sets: 0 }, { planned_sets: 2.5 }, { rep_range_min: -1 },
    { rep_range_max: 8.5 }, { rep_range_min: 11, rep_range_max: 10 },
    { rest_seconds: -1 }, { rest_seconds: Infinity },
  ])('rejects invalid program settings %j without changing saved configuration', update => {
    const original = useAppStore.getState().workoutExercises.find(item => item.id === 'we-push-1');
    useAppStore.getState().updateWorkoutExercise('we-push-1', update);
    expect(useAppStore.getState().workoutExercises.find(item => item.id === 'we-push-1')).toEqual(original);
  });

  it('adds a zero-rest plan without replacing valid zero values with defaults', () => {
    useAppStore.getState().addExerciseToDay('day-push', {
      exercise_id: 'ex-bench', planned_sets: 1, rep_range_min: 0, rep_range_max: 0, rest_seconds: 0,
    });
    expect(useAppStore.getState().workoutExercises.at(-1)).toMatchObject({
      planned_sets: 1, rep_range_min: 0, rep_range_max: 0, rest_seconds: 0,
    });
    const count = useAppStore.getState().workoutExercises.length;
    useAppStore.getState().addExerciseToDay('day-push', { exercise_id: 'ex-bench', planned_sets: 0 });
    expect(useAppStore.getState().workoutExercises).toHaveLength(count);
  });

  it('cannot start a timer or complete a set while reviewing a workout', () => {
    useAppStore.getState().startWorkout('day-push');
    useAppStore.getState().addSet('we-push-1');
    const id = useAppStore.getState().activeSets[0]!.id;
    useAppStore.getState().endWorkout();
    useAppStore.getState().completeSet(id);
    useAppStore.getState().startRestTimer(90);
    expect(useAppStore.getState().activeSets[0]?.status).toBe('PLANNED');
    expect(useAppStore.getState().restTimerActive).toBe(false);
    expect(useAppStore.getState().restTimerEndsAt).toBeNull();
  });

  it('rejects invalid timer durations and treats zero rest as no timer', () => {
    useAppStore.getState().startRestTimer(90);
    expect(useAppStore.getState().restTimerActive).toBe(false);
    useAppStore.getState().startWorkout('day-push');
    for (const seconds of [-1, Infinity, NaN, Number.MAX_VALUE]) {
      useAppStore.getState().startRestTimer(seconds);
      expect(useAppStore.getState().restTimerActive).toBe(false);
    }
    useAppStore.getState().startRestTimer(30);
    expect(useAppStore.getState().restTimerActive).toBe(true);
    useAppStore.getState().startRestTimer(0);
    expect(useAppStore.getState()).toMatchObject({ restTimerActive: false, restTimerEndsAt: null, restTimerSeconds: 0 });
  });
});
