import type { StateCreator } from 'zustand';
import { toLocalDateKey } from '../../tracker/model/analytics';
import {
  EXERCISE_CATALOG,
  SEED_PROGRAM,
  SEED_WORKOUT_DAYS,
  SEED_WORKOUT_EXERCISES
} from '../../tracker/model/seed';
import type { TrackerEditorState } from '../../tracker/model/tracker-store';
import type {
  Exercise,
  WorkoutSession,
  WorkoutSet,
  WorkoutProgram,
  WorkoutDay,
  WorkoutDayFields,
  WorkoutExercise,
  WorkoutScheduleMode,
  WorkoutScheduleOverride
} from '../../tracker/model/types';
import { getProgressionSuggestion } from './workout-progression';
import { findLastSessionSets } from './workout-rep-history';
import { getPlannedSetCounts } from './workout-adherence';
import {
  suggestStarterPlan,
  type StarterPlanPreferences
} from './starter-plan';
import { isValidSetInput, isValidWorkoutPlan } from './workout-validation';
import {
  getActiveWorkoutProgram,
  getProgramDays,
  getSessionExerciseId,
  getWorkoutFallbackExercise,
  shouldArchiveWorkoutProgram
} from './workout-plans';
import {
  getWorkoutCancelMoveOverrides,
  getWorkoutMoveOverrides
} from './workout-schedule';

function restartWeeklySchedule(days: WorkoutDay[], programId: string) {
  const scheduleFrom = toLocalDateKey(new Date());
  return days.map((day) =>
    day.program_id === programId
      ? { ...day, schedule_from_date: scheduleFrom, is_modified: true }
      : day
  );
}

export interface WorkoutState {
  exercises: Exercise[];
  programs: WorkoutProgram[];
  activeProgramId: string | null;
  workoutDays: WorkoutDay[];
  workoutExercises: WorkoutExercise[];
  workoutScheduleOverrides: WorkoutScheduleOverride[];

  // Historical Data
  workoutHistory: WorkoutSession[];
  setHistory: WorkoutSet[];

  // Timer State
  restTimerActive: boolean;
  restTimerSeconds: number;
  restTimerEndsAt: number | null;

  // Active Session State
  activeSession: WorkoutSession | null;
  activeSets: WorkoutSet[];

  // Timer Actions
  startRestTimer: (seconds: number) => void;
  stopRestTimer: () => void;
  resetRestTimer: () => void;

  // Workout Actions
  startWorkout: (workoutDayId: string) => void;
  endWorkout: () => void;
  saveWorkout: () => void;
  discardWorkout: () => void;
  loadPlannedSets: (we: WorkoutExercise) => void;
  applyProgressionSuggestion: (workoutExerciseId: string) => void;
  substituteWorkoutExercise: (
    workoutExerciseId: string,
    exerciseId: string
  ) => void;

  // Set Actions
  addSet: (workoutExerciseId: string) => void;
  removeSet: (setId: string) => void;
  duplicateSet: (setId: string) => void;
  updateSet: (setId: string, weight: number, reps: number) => void;
  completeSet: (setId: string) => void;
  uncompleteSet: (setId: string) => void;

  getLastSessionSets: (
    exerciseId: string,
    preferredSlotId?: string
  ) => WorkoutSet[];

  // Exercise Library and Workout Plans
  addCustomExercise: (exercise: Omit<Exercise, 'id'>) => void;
  updateExercise: (id: string, updates: Partial<Exercise>) => void;
  hideExercise: (id: string) => void;

  createWorkoutProgram: (name: string, sourceId?: string) => string | undefined;
  createStarterProgram: (
    preferences: StarterPlanPreferences
  ) => { programId: string; firstDayId: string } | undefined;
  renameWorkoutProgram: (programId: string, name: string) => void;
  selectWorkoutProgram: (programId: string) => void;
  removeWorkoutProgram: (programId: string) => void;
  restoreWorkoutProgram: (programId: string) => void;
  addWorkoutDay: (programId: string, fields: WorkoutDayFields) => void;
  updateWorkoutDay: (dayId: string, fields: WorkoutDayFields) => void;
  cloneWorkoutDay: (
    dayId: string,
    destination?: { programId: string; fields: WorkoutDayFields }
  ) => string | undefined;
  moveWorkoutDay: (dayId: string, direction: -1 | 1) => void;
  setWorkoutDayArchived: (dayId: string, archived: boolean) => void;
  setWorkoutScheduleMode: (
    programId: string,
    mode: WorkoutScheduleMode
  ) => void;
  rescheduleWorkoutDay: (override: WorkoutScheduleOverride) => boolean;
  cancelWorkoutReschedule: (dayId: string, fromDate: string) => boolean;

  addExerciseToDay: (
    dayId: string,
    details: Partial<WorkoutExercise> & { exercise_id: string }
  ) => void;
  removeExerciseFromDay: (workoutExerciseId: string) => void;
  updateWorkoutExercise: (
    workoutExerciseId: string,
    updates: Partial<WorkoutExercise>
  ) => void;
  reorderExercises: (
    dayId: string,
    orderedWorkoutExerciseIds: string[]
  ) => void;
}

function copyDayExercises(
  exercises: WorkoutExercise[],
  sourceDayId: string,
  targetDayId: string
) {
  return exercises
    .filter(
      (exercise) =>
        exercise.workout_day_id === sourceDayId && exercise.is_active !== false
    )
    .map((exercise) => ({
      ...exercise,
      id: 'we-' + crypto.randomUUID(),
      workout_day_id: targetDayId,
      is_system: false,
      is_modified: true
    }));
}

function validDayFields(fields: WorkoutDayFields) {
  return (
    fields.name.trim() !== '' &&
    Number.isInteger(fields.day_of_week) &&
    fields.day_of_week >= 0 &&
    fields.day_of_week <= 6
  );
}

export const createWorkoutSlice: StateCreator<
  TrackerEditorState,
  [],
  [],
  WorkoutState
> = (set, get) => ({
  exercises: EXERCISE_CATALOG,
  programs: [SEED_PROGRAM],
  activeProgramId: null,
  workoutDays: SEED_WORKOUT_DAYS,
  workoutExercises: SEED_WORKOUT_EXERCISES,
  workoutScheduleOverrides: [],

  workoutHistory: [],
  setHistory: [],

  restTimerActive: false,
  restTimerSeconds: 90,
  restTimerEndsAt: null,

  activeSession: null,
  activeSets: [],

  // Timer
  startRestTimer: (seconds) => {
    const deadline = Date.now() + Math.ceil(seconds * 1000);
    if (
      get().activeSession?.status !== 'IN_PROGRESS' ||
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      !Number.isFinite(new Date(deadline).getTime())
    )
      return;
    set({
      restTimerActive: seconds > 0,
      restTimerSeconds: seconds,
      restTimerEndsAt: seconds > 0 ? deadline : null
    });
  },

  stopRestTimer: () => set({ restTimerActive: false, restTimerEndsAt: null }),
  resetRestTimer: () => {
    const state = get();
    if (state.restTimerActive) state.startRestTimer(state.restTimerSeconds);
  },

  // Workout
  startWorkout: (workoutDayId) => {
    const { activeSession, workoutDays, workoutExercises, user } = get();
    if (activeSession) return;
    const day = workoutDays.find((entry) => entry.id === workoutDayId);
    const sessionId = 'session-' + crypto.randomUUID();
    set({
      activeSession: {
        id: sessionId,
        user_id: user.id,
        workout_day_id: workoutDayId,
        workout_day_name: day?.name,
        start_time: new Date().toISOString(),
        status: 'IN_PROGRESS',
        total_volume: 0,
        planned_set_counts: getPlannedSetCounts(workoutDayId, workoutExercises),
        loaded_planned_exercises: []
      },
      activeSets: []
    });
  },

  endWorkout: () => {
    const { activeSession, activeSets, workoutExercises } = get();
    if (!activeSession || activeSession.status !== 'IN_PROGRESS') return;

    const completedSets = activeSets.filter((s) => s.status === 'COMPLETED');
    const sessionVolume = completedSets.reduce((acc, curr) => {
      const w = Number(curr.weight);
      const r = Number(curr.reps);
      if (isFinite(w) && isFinite(r) && w >= 0 && r >= 0) {
        return acc + w * r;
      }
      return acc;
    }, 0);

    set({
      activeSession: {
        ...activeSession,
        planned_set_counts:
          activeSession.planned_set_counts ??
          getPlannedSetCounts(activeSession.workout_day_id, workoutExercises),
        end_time: new Date().toISOString(),
        status: 'REVIEWING',
        total_volume: Math.round(sessionVolume)
      },
      restTimerActive: false,
      restTimerEndsAt: null
    });
  },

  saveWorkout: () => {
    const {
      activeSession,
      activeSets,
      workoutHistory,
      setHistory,
      workoutExercises
    } = get();
    if (!activeSession || activeSession.status !== 'REVIEWING') return;

    const completedSets = activeSets.filter((s) => s.status === 'COMPLETED');

    const completedSession: WorkoutSession = {
      ...activeSession,
      planned_set_counts:
        activeSession.planned_set_counts ??
        getPlannedSetCounts(activeSession.workout_day_id, workoutExercises),
      status: 'COMPLETED'
    };

    set({
      workoutHistory: [...workoutHistory, completedSession],
      setHistory: [...setHistory, ...completedSets],
      activeSession: null,
      activeSets: []
    });
  },

  discardWorkout: () =>
    set({
      activeSession: null,
      activeSets: [],
      restTimerActive: false,
      restTimerEndsAt: null
    }),

  loadPlannedSets: (we) => {
    const { activeSession, activeSets } = get();
    if (activeSession?.status !== 'IN_PROGRESS') return;

    if (activeSession.loaded_planned_exercises?.includes(we.id)) return;

    const exerciseId = getSessionExerciseId(activeSession, we);
    const historicalSets = new Map(
      get()
        .getLastSessionSets(exerciseId, we.id)
        .map((set) => [set.set_number, set])
    );
    const plannedCounts = activeSession.planned_set_counts;
    const plannedCount =
      plannedCounts && Object.hasOwn(plannedCounts, we.id)
        ? plannedCounts[we.id]
        : undefined;

    const newSets: WorkoutSet[] = Array.from({
      length: plannedCount ?? we.planned_sets
    }).map((_, idx) => {
      const previous = historicalSets.get(idx + 1);

      return {
        id: 'set-' + crypto.randomUUID(),
        session_id: activeSession.id,
        workout_exercise_id: we.id,
        ...(exerciseId !== we.exercise_id ? { exercise_id: exerciseId } : {}),
        ...(plannedCounts && plannedCount === undefined
          ? { is_extra: true }
          : {}),
        set_number: idx + 1,
        weight: previous?.weight ?? 0,
        reps: previous?.reps ?? we.rep_range_max,
        status: 'PLANNED'
      };
    });

    set({
      activeSession: {
        ...activeSession,
        loaded_planned_exercises: [
          ...(activeSession.loaded_planned_exercises ?? []),
          we.id
        ]
      },
      activeSets: [...activeSets, ...newSets]
    });
  },

  applyProgressionSuggestion: (workoutExerciseId) =>
    set((state) => {
      const plan = state.workoutExercises.find(
        (exercise) => exercise.id === workoutExerciseId
      );
      const suggestion = plan ? getProgressionSuggestion(plan, state) : null;
      if (!suggestion) return state;
      const repsById = new Map(
        suggestion.sets.map((set) => [set.id, set.reps])
      );
      return {
        activeSets: state.activeSets.map((set) => {
          const reps = repsById.get(set.id);
          return reps === undefined
            ? set
            : { ...set, weight: suggestion.weight, reps };
        })
      };
    }),

  substituteWorkoutExercise: (slotId, exerciseId) =>
    set((state) => {
      const { activeSession, activeSets, workoutExercises, exercises } = state;
      if (activeSession?.status !== 'IN_PROGRESS') return state;
      const slot = workoutExercises.find(
        (entry) =>
          entry.id === slotId &&
          entry.workout_day_id === activeSession.workout_day_id &&
          entry.is_active !== false
      );
      if (
        !slot ||
        getSessionExerciseId(activeSession, slot) === exerciseId ||
        !exercises.some(
          (exercise) =>
            exercise.id === exerciseId &&
            (exercise.is_active !== false || exerciseId === slot.exercise_id)
        ) ||
        activeSets.some(
          (set) =>
            set.workout_exercise_id === slotId && set.status === 'COMPLETED'
        )
      )
        return state;

      const replacement =
        exerciseId === slot.exercise_id ? undefined : exerciseId;
      const substitutions = {
        ...activeSession.exercise_substitutions,
        [slotId]: exerciseId
      };
      if (!replacement) delete substitutions[slotId];
      const previousSets = get().getLastSessionSets(exerciseId, slotId);
      return {
        activeSession: {
          ...activeSession,
          exercise_substitutions: substitutions
        },
        activeSets: activeSets.map((set) => {
          if (set.workout_exercise_id !== slotId) return set;
          const previousSet = previousSets.find(
            (previous) => previous.set_number === set.set_number
          );
          return {
            ...set,
            exercise_id: replacement,
            status: 'PLANNED',
            weight: previousSet?.weight ?? 0,
            reps: previousSet?.reps ?? slot.rep_range_max
          };
        })
      };
    }),

  // Set Mutations
  addSet: (workoutExerciseId) => {
    const { activeSession, activeSets, workoutExercises } = get();
    if (activeSession?.status !== 'IN_PROGRESS') return;
    const plan = workoutExercises.find(
      (entry) => entry.id === workoutExerciseId
    );
    const exerciseId = plan && getSessionExerciseId(activeSession, plan);

    const existingSets = activeSets.filter(
      (s) => s.workout_exercise_id === workoutExerciseId
    );
    let weight = 0;
    let reps = 0;

    const lastSet = existingSets[existingSets.length - 1];

    if (lastSet) {
      weight = lastSet.weight;
      reps = lastSet.reps;
    } else {
      if (plan && exerciseId) {
        reps = plan.rep_range_max;
        const historicalSets = get().getLastSessionSets(exerciseId, plan.id);
        if (historicalSets.length > 0) {
          const prevFirstSet =
            historicalSets.find((s) => s.set_number === 1) || historicalSets[0];
          if (prevFirstSet) {
            weight = prevFirstSet.weight;
            reps = prevFirstSet.reps;
          }
        }
      }
    }

    const newSet = {
      id: 'set-' + crypto.randomUUID(),
      session_id: activeSession.id,
      workout_exercise_id: workoutExerciseId,
      ...(exerciseId && exerciseId !== plan?.exercise_id
        ? { exercise_id: exerciseId }
        : {}),
      set_number: existingSets.length + 1,
      weight: weight,
      reps: reps,
      is_extra: true,
      status: 'PLANNED' as const
    };

    const newSetsList = [...activeSets, newSet];
    let counter = 1;
    const renumbered = newSetsList.map((s) => {
      if (s.workout_exercise_id === workoutExerciseId) {
        return { ...s, set_number: counter++ };
      }
      return s;
    });
    set({ activeSets: renumbered });
  },

  removeSet: (setId) => {
    const state = get();
    if (state.activeSession?.status !== 'IN_PROGRESS') return;
    const targetSet = state.activeSets.find((s) => s.id === setId);
    if (!targetSet) return;
    const filtered = state.activeSets.filter((s) => s.id !== setId);
    let counter = 1;
    const renumbered = filtered.map((s) => {
      if (s.workout_exercise_id === targetSet.workout_exercise_id) {
        return { ...s, set_number: counter++ };
      }
      return s;
    });
    set({ activeSets: renumbered });
  },

  duplicateSet: (setId) => {
    const { activeSession, activeSets } = get();
    if (activeSession?.status !== 'IN_PROGRESS') return;

    const setToDup = activeSets.find((s) => s.id === setId);
    if (!setToDup) return;

    const existingSets = activeSets.filter(
      (s) => s.workout_exercise_id === setToDup.workout_exercise_id
    );

    const newSet: WorkoutSet = {
      ...setToDup,
      id: 'set-' + crypto.randomUUID(),
      set_number: existingSets.length + 1,
      is_extra: true,
      status: 'PLANNED'
    };

    set({ activeSets: [...activeSets, newSet] });
  },

  updateSet: (setId, weight, reps) =>
    set((state) =>
      state.activeSession?.status !== 'IN_PROGRESS' ||
      !isValidSetInput(weight, reps)
        ? state
        : {
            activeSets: state.activeSets.map((s) =>
              s.id === setId && s.status !== 'COMPLETED'
                ? { ...s, weight, reps }
                : s
            )
          }
    ),

  completeSet: (setId) => {
    if (get().activeSession?.status !== 'IN_PROGRESS') return;
    const { workoutExercises, activeSets: currentSets } = get();
    const setToComplete = currentSets.find((s) => s.id === setId);
    if (
      !setToComplete ||
      setToComplete.status === 'COMPLETED' ||
      !isValidSetInput(setToComplete.weight, setToComplete.reps)
    )
      return;

    // Resolve the real exercise_id via workout_exercise mapping
    const weConfig = workoutExercises.find(
      (we) => we.id === setToComplete.workout_exercise_id
    );

    set((state) => ({
      activeSets: state.activeSets.map((s) =>
        s.id === setId ? { ...s, status: 'COMPLETED' } : s
      )
    }));

    // Start rest timer after state is committed
    if (weConfig) {
      get().startRestTimer(weConfig.rest_seconds);
    }
  },

  uncompleteSet: (setId) => {
    set((state) =>
      state.activeSession?.status !== 'IN_PROGRESS'
        ? state
        : {
            activeSets: state.activeSets.map((s) =>
              s.id === setId && s.status === 'COMPLETED'
                ? { ...s, status: 'PLANNED' }
                : s
            )
          }
    );
  },

  getLastSessionSets: (exerciseId, preferredSlotId) => {
    const { setHistory, workoutHistory, workoutExercises, user } = get();
    return findLastSessionSets(
      exerciseId,
      user.id,
      workoutHistory,
      setHistory,
      workoutExercises,
      preferredSlotId
    );
  },

  // Exercise Library and Workout Plans
  addCustomExercise: (exercise) =>
    set((state) => ({
      exercises: [
        ...state.exercises,
        {
          ...exercise,
          id: 'ex-custom-' + crypto.randomUUID(),
          is_custom: true,
          is_active: true,
          is_system: false,
          is_modified: true
        }
      ]
    })),

  updateExercise: (id, updates) =>
    set((state) => ({
      exercises: state.exercises.map((e) =>
        e.id === id ? { ...e, ...updates, is_modified: true } : e
      )
    })),

  hideExercise: (id) =>
    set((state) => ({
      exercises: state.exercises.map((e) =>
        e.id === id ? { ...e, is_active: false, is_modified: true } : e
      )
    })),

  createStarterProgram: (preferences) => {
    const state = get();
    const plan = suggestStarterPlan(preferences, state.exercises);
    if (!plan) return;

    const programId = 'prog-' + crypto.randomUUID();
    const program: WorkoutProgram = {
      id: programId,
      name: plan.name,
      phase: plan.phase,
      description: 'Giáo án gợi ý',
      schedule_mode: 'rotation',
      is_system: false,
      is_modified: true
    };
    const scheduleFrom = toLocalDateKey(new Date());
    const days: WorkoutDay[] = plan.days.map(
      ({ name, focus, notes, day_of_week }, index) => ({
        id: 'wd-' + crypto.randomUUID(),
        program_id: programId,
        order_index: index,
        name,
        focus,
        notes,
        day_of_week,
        schedule_from_date: scheduleFrom,
        is_active: true,
        is_system: false,
        is_modified: true
      })
    );
    const firstDay = days[0];
    if (!firstDay) return;
    const slots: WorkoutExercise[] = days.flatMap((day, dayIndex) =>
      (plan.days[dayIndex]?.exercises ?? []).map((exercise, order_index) => ({
        ...plan.prescription,
        id: 'we-' + crypto.randomUUID(),
        workout_day_id: day.id,
        exercise_id: exercise.id,
        order_index,
        notes: '',
        is_active: true,
        is_system: false,
        is_modified: true
      }))
    );

    set({
      programs: [...state.programs, program],
      activeProgramId: programId,
      workoutDays: [...state.workoutDays, ...days],
      workoutExercises: [...state.workoutExercises, ...slots]
    });
    return { programId, firstDayId: firstDay.id };
  },

  createWorkoutProgram: (name, sourceId) => {
    const { programs, workoutDays, workoutExercises } = get();
    const source = programs.find((program) => program.id === sourceId);
    if (!name.trim() || (sourceId && !source)) return;
    const id = 'prog-' + crypto.randomUUID();
    const program: WorkoutProgram = {
      ...source,
      id,
      name: name.trim(),
      phase: source?.phase ?? '',
      description: source?.description ?? '',
      is_archived: false,
      is_system: false,
      is_modified: true
    };
    const copiedDays: WorkoutDay[] = [];
    const copiedExercises: WorkoutExercise[] = [];
    if (source) {
      const scheduleFrom = toLocalDateKey(new Date());
      for (const day of getProgramDays(workoutDays, source.id)) {
        const dayId = 'wd-' + crypto.randomUUID();
        copiedDays.push({
          ...day,
          id: dayId,
          program_id: id,
          order_index: copiedDays.length,
          schedule_from_date: scheduleFrom,
          is_system: false,
          is_modified: true
        });
        copiedExercises.push(
          ...copyDayExercises(workoutExercises, day.id, dayId)
        );
      }
    }
    set({
      programs: [...programs, program],
      workoutDays: [...workoutDays, ...copiedDays],
      workoutExercises: [...workoutExercises, ...copiedExercises],
      ...(programs.some((item) => !item.is_archived)
        ? {}
        : { activeProgramId: id })
    });
    return id;
  },

  renameWorkoutProgram: (programId, name) =>
    set((state) =>
      !name.trim()
        ? state
        : {
            programs: state.programs.map((program) =>
              program.id === programId
                ? { ...program, name: name.trim(), is_modified: true }
                : program
            )
          }
    ),

  selectWorkoutProgram: (programId) =>
    set((state) => {
      const program = state.programs.find(
        (entry) => entry.id === programId && !entry.is_archived
      );
      if (!program) return state;
      return {
        activeProgramId: programId,
        ...(getActiveWorkoutProgram(state.programs, state.activeProgramId)
          ?.id === programId
          ? {}
          : {
              workoutDays: restartWeeklySchedule(state.workoutDays, programId)
            })
      };
    }),

  removeWorkoutProgram: (programId) =>
    set((state) => {
      const program = state.programs.find((entry) => entry.id === programId);
      if (!program) return state;
      const activeProgramId =
        state.activeProgramId === programId ? null : state.activeProgramId;
      const archive = shouldArchiveWorkoutProgram(
        program,
        state.workoutDays,
        state.workoutHistory,
        state.activeSession
      );
      const programs = archive
        ? state.programs.map((entry) =>
            entry.id === programId
              ? { ...entry, is_archived: true, is_modified: true }
              : entry
          )
        : state.programs.filter((entry) => entry.id !== programId);
      const previous = getActiveWorkoutProgram(
        state.programs,
        state.activeProgramId
      );
      const next = getActiveWorkoutProgram(programs, activeProgramId);
      const workoutDays =
        next && next.id !== previous?.id
          ? restartWeeklySchedule(state.workoutDays, next.id)
          : state.workoutDays;
      if (archive) return { programs, activeProgramId, workoutDays };

      const dayIds = new Set(
        getProgramDays(state.workoutDays, programId, true).map((day) => day.id)
      );
      return {
        programs,
        workoutDays: workoutDays.filter((day) => !dayIds.has(day.id)),
        workoutExercises: state.workoutExercises.filter(
          (exercise) => !dayIds.has(exercise.workout_day_id)
        ),
        workoutScheduleOverrides: state.workoutScheduleOverrides.filter(
          (entry) => !dayIds.has(entry.workout_day_id)
        ),
        activeProgramId
      };
    }),

  restoreWorkoutProgram: (programId) =>
    set((state) => {
      if (
        !state.programs.some(
          (program) => program.id === programId && program.is_archived
        )
      )
        return state;
      return {
        programs: state.programs.map((program) =>
          program.id === programId
            ? { ...program, is_archived: false, is_modified: true }
            : program
        ),
        workoutDays: restartWeeklySchedule(state.workoutDays, programId)
      };
    }),

  addWorkoutDay: (programId, fields) =>
    set((state) => {
      if (
        !validDayFields(fields) ||
        !state.programs.some(
          (program) => program.id === programId && !program.is_archived
        )
      )
        return state;
      const order = getProgramDays(state.workoutDays, programId, true);
      const lastOrder = order.at(-1)?.order_index ?? order.length - 1;
      return {
        workoutDays: [
          ...state.workoutDays,
          {
            ...fields,
            name: fields.name.trim(),
            id: 'wd-' + crypto.randomUUID(),
            program_id: programId,
            order_index: lastOrder + 1,
            schedule_from_date: toLocalDateKey(new Date()),
            is_active: true,
            is_system: false,
            is_modified: true
          }
        ]
      };
    }),

  updateWorkoutDay: (dayId, fields) =>
    set((state) => {
      const day = state.workoutDays.find((entry) => entry.id === dayId);
      if (!day || !validDayFields(fields)) return state;
      const name = fields.name.trim();
      const scheduleFrom =
        day.day_of_week === fields.day_of_week
          ? day.schedule_from_date
          : toLocalDateKey(new Date());
      return {
        workoutDays: state.workoutDays.map((entry) =>
          entry.id === dayId
            ? {
                ...entry,
                ...fields,
                name,
                schedule_from_date: scheduleFrom,
                is_modified: true
              }
            : entry
        ),
        ...(day.name === name
          ? {}
          : {
              workoutHistory: state.workoutHistory.map((session) =>
                session.workout_day_id === dayId && !session.workout_day_name
                  ? { ...session, workout_day_name: day.name }
                  : session
              )
            })
      };
    }),

  cloneWorkoutDay: (dayId, destination) => {
    const { programs, workoutDays, workoutExercises } = get();
    const source = workoutDays.find(
      (day) => day.id === dayId && day.is_active !== false
    );
    if (!source) return;
    const programId = destination?.programId ?? source.program_id;
    const fields = destination?.fields ?? {
      ...source,
      name: source.name + ' (bản sao)'
    };
    if (
      !validDayFields(fields) ||
      !programs.some(
        (program) => program.id === programId && !program.is_archived
      )
    )
      return;

    const order = getProgramDays(workoutDays, programId, true);
    const lastOrder = order.at(-1)?.order_index ?? order.length - 1;
    const id = 'wd-' + crypto.randomUUID();
    set({
      workoutDays: [
        ...workoutDays,
        {
          ...fields,
          id,
          program_id: programId,
          name: fields.name.trim(),
          order_index: lastOrder + 1,
          schedule_from_date: toLocalDateKey(new Date()),
          is_active: true,
          is_system: false,
          is_modified: true
        }
      ],
      workoutExercises: [
        ...workoutExercises,
        ...copyDayExercises(workoutExercises, dayId, id)
      ]
    });
    return id;
  },

  moveWorkoutDay: (dayId, direction) =>
    set((state) => {
      const target = state.workoutDays.find(
        (day) => day.id === dayId && day.is_active !== false
      );
      if (!target) return state;
      const days = getProgramDays(state.workoutDays, target.program_id);
      const from = days.findIndex((day) => day.id === dayId);
      const to = from + direction;
      if (!days[from] || !days[to]) return state;
      days.splice(from, 1);
      days.splice(to, 0, target);
      const order = new Map(days.map((day, index) => [day.id, index]));
      return {
        workoutDays: state.workoutDays.map((day) => {
          const index = order.get(day.id);
          return index === undefined
            ? day
            : { ...day, order_index: index, is_modified: true };
        })
      };
    }),

  setWorkoutDayArchived: (dayId, archived) =>
    set((state) => ({
      workoutDays: state.workoutDays.map((day) =>
        day.id === dayId
          ? {
              ...day,
              is_active: !archived,
              is_modified: true,
              ...(!archived && !day.is_active
                ? { schedule_from_date: toLocalDateKey(new Date()) }
                : {})
            }
          : day
      )
    })),

  setWorkoutScheduleMode: (programId, mode) =>
    set((state) => {
      const program = state.programs.find(
        (entry) => entry.id === programId && !entry.is_archived
      );
      if (!program || (program.schedule_mode ?? 'weekly') === mode)
        return state;
      return {
        programs: state.programs.map((entry) =>
          entry.id === programId
            ? { ...entry, schedule_mode: mode, is_modified: true }
            : entry
        ),
        ...(mode === 'weekly'
          ? { workoutDays: restartWeeklySchedule(state.workoutDays, programId) }
          : {})
      };
    }),

  rescheduleWorkoutDay: (override) => {
    const state = get();
    const day = state.workoutDays.find(
      (entry) => entry.id === override.workout_day_id
    );
    const program = state.programs.find(
      (entry) => entry.id === day?.program_id
    );
    const workoutScheduleOverrides = getWorkoutMoveOverrides(
      program,
      state,
      override
    );
    if (!workoutScheduleOverrides) return false;
    set({ workoutScheduleOverrides });
    return true;
  },

  cancelWorkoutReschedule: (dayId, fromDate) => {
    const workoutScheduleOverrides = getWorkoutCancelMoveOverrides(
      get(),
      dayId,
      fromDate
    );
    if (!workoutScheduleOverrides) return false;
    set({ workoutScheduleOverrides });
    return true;
  },

  addExerciseToDay: (dayId, details) =>
    set((state) => {
      const activeForDay = state.workoutExercises
        .filter((we) => we.workout_day_id === dayId && we.is_active !== false)
        .sort((a, b) => a.order_index - b.order_index);
      const activeIdsToNewIndex = new Map(
        activeForDay.map((we, idx) => [we.id, idx])
      );

      const newExercise: WorkoutExercise = {
        id: 'we-' + crypto.randomUUID(),
        workout_day_id: dayId,
        exercise_id: details.exercise_id,
        fallback_exercise_id: details.fallback_exercise_id,
        order_index: activeForDay.length,
        planned_sets: details.planned_sets ?? 3,
        rep_range_min: details.rep_range_min ?? 8,
        rep_range_max: details.rep_range_max ?? 12,
        rest_seconds: details.rest_seconds ?? 90,
        progression_increment_kg: details.progression_increment_kg,
        notes: details.notes || '',
        is_active: true,
        is_system: false,
        is_modified: true
      };

      if (
        !isValidWorkoutPlan(newExercise) ||
        (newExercise.fallback_exercise_id !== undefined &&
          !getWorkoutFallbackExercise(newExercise, state.exercises))
      )
        return state;

      const updatedExercises = state.workoutExercises.map((we) => {
        if (we.workout_day_id === dayId && we.is_active !== false) {
          return { ...we, order_index: activeIdsToNewIndex.get(we.id)! };
        }
        return we;
      });

      return {
        workoutExercises: [...updatedExercises, newExercise],
        ...(activeForDay.length
          ? {}
          : {
              workoutDays: state.workoutDays.map((day) =>
                day.id === dayId
                  ? {
                      ...day,
                      schedule_from_date: toLocalDateKey(new Date()),
                      is_modified: true
                    }
                  : day
              )
            })
      };
    }),

  removeExerciseFromDay: (weId) =>
    set((state) => ({
      workoutExercises: state.workoutExercises.map((we) =>
        we.id === weId ? { ...we, is_active: false, is_modified: true } : we
      )
    })),

  updateWorkoutExercise: (weId, updates) =>
    set((state) => ({
      workoutExercises: state.workoutExercises.map((we) => {
        if (we.id !== weId) return we;
        const next = { ...we, ...updates };
        if (!isValidWorkoutPlan(next)) return we;
        const fallbackChanged =
          next.fallback_exercise_id !== we.fallback_exercise_id ||
          next.exercise_id !== we.exercise_id;
        if (
          fallbackChanged &&
          next.fallback_exercise_id !== undefined &&
          !getWorkoutFallbackExercise(next, state.exercises)
        )
          return we;
        return { ...next, is_modified: true };
      })
    })),

  reorderExercises: (dayId, orderedIds) =>
    set((state) => {
      const updated = state.workoutExercises.map((we) => {
        if (we.workout_day_id !== dayId) return we;
        const newIndex = orderedIds.indexOf(we.id);
        return newIndex !== -1
          ? { ...we, order_index: newIndex, is_modified: true }
          : we;
      });
      return { workoutExercises: updated };
    })
});
