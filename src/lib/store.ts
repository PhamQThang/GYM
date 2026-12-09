import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { User, WorkoutSession, WorkoutSet, Exercise, WorkoutProgram, WorkoutDay, WorkoutDayFields, WorkoutExercise, WorkoutScheduleMode, WorkoutScheduleOverride, Food, MealTemplate, Meal, MealItem, WeightLog } from './types';
import { EXERCISE_CATALOG, SEED_PROGRAM, SEED_WORKOUT_DAYS, SEED_WORKOUT_EXERCISES, SEED_FOODS, SEED_MEAL_TEMPLATES, SEED_MEALS, SEED_MEAL_ITEMS, SEED_WEIGHT_LOGS } from './seed';
import { toLocalDateKey, localDateKeyToVietnamNoonIso } from './analytics';
import { isValidSetInput, isValidWorkoutPlan } from './workout-validation';
import { getProgressionSuggestion } from './workout-progression';
import { getEnglishExerciseName } from './exercise-names';
import { getProgramDays, getSessionExerciseId, getWorkoutDateWeekday, getWorkoutFallbackExercise, shouldArchiveWorkoutProgram } from './workout-plans';

const MOCK_USER: User = {
  id: 'u-1',
  name: 'Quang Nguyen',
  height: 175,
  current_weight: 65.0,
  target_weight: 70.0,
  goal_type: 'Maintenance',
  target_calories: 3000,
  target_protein: 200,
  target_carbs: 350,
  target_fat: 85,
  weight_unit: 'kg',
  energy_unit: 'kcal',
  soundEnabled: true
};

export interface AppState {
  // Config & Domain Data
  user: User;
  exercises: Exercise[];
  programs: WorkoutProgram[];
  activeProgramId: string | null;
  workoutDays: WorkoutDay[];
  workoutExercises: WorkoutExercise[];
  workoutScheduleOverrides: WorkoutScheduleOverride[];

  // Phase 3 Data
  foods: Food[];
  mealTemplates: MealTemplate[];
  meals: Meal[];
  mealItems: MealItem[];
  weightLogs: WeightLog[];
  waterLogs: Record<string, number>;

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
  substituteWorkoutExercise: (workoutExerciseId: string, exerciseId: string) => void;

  // Set Actions
  addSet: (workoutExerciseId: string) => void;
  removeSet: (setId: string) => void;
  duplicateSet: (setId: string) => void;
  updateSet: (setId: string, weight: number, reps: number) => void;
  completeSet: (setId: string) => void;
  uncompleteSet: (setId: string) => void;

  // Phase 3 Actions
  logMealItem: (mealId: string, food: Food, dateKey: string) => void;
  removeMealItem: (itemId: string) => void;
  completeMeal: (mealId: string) => void;
  addWater: (ml: number, dateKey: string) => void;
  logWeight: (weight: number) => void;

  // Utilities
  getWaterForDate: (dateKey: string) => number;
  getMealsForDate: (dateKey: string) => Meal[];
  ensureMealsForDate: (dateKey: string) => void;
  getLastSessionSets: (exerciseId: string, preferredSlotId?: string) => WorkoutSet[];

  // Customization Actions (Phase 7)
  addCustomExercise: (exercise: Omit<Exercise, 'id'>) => void;
  updateExercise: (id: string, updates: Partial<Exercise>) => void;
  hideExercise: (id: string) => void;

  createWorkoutProgram: (name: string, sourceId?: string) => string | undefined;
  renameWorkoutProgram: (programId: string, name: string) => void;
  selectWorkoutProgram: (programId: string) => void;
  removeWorkoutProgram: (programId: string) => void;
  restoreWorkoutProgram: (programId: string) => void;
  addWorkoutDay: (programId: string, fields: WorkoutDayFields) => void;
  updateWorkoutDay: (dayId: string, fields: WorkoutDayFields) => void;
  cloneWorkoutDay: (dayId: string) => void;
  moveWorkoutDay: (dayId: string, direction: -1 | 1) => void;
  setWorkoutDayArchived: (dayId: string, archived: boolean) => void;
  setWorkoutScheduleMode: (programId: string, mode: WorkoutScheduleMode) => void;
  rescheduleWorkoutDay: (override: WorkoutScheduleOverride) => boolean;
  cancelWorkoutReschedule: (dayId: string, fromDate: string) => void;

  addExerciseToDay: (dayId: string, details: Partial<WorkoutExercise> & { exercise_id: string }) => void;
  removeExerciseFromDay: (workoutExerciseId: string) => void;
  updateWorkoutExercise: (workoutExerciseId: string, updates: Partial<WorkoutExercise>) => void;
  reorderExercises: (dayId: string, orderedWorkoutExerciseIds: string[]) => void;

  // Phase 9 Settings & Data Management
  updateUser: (updates: Partial<User>) => void;
  importState: (candidateState: Partial<PersistedAppData>) => void;
  resetApp: () => void;
}

export const PERSISTED_DATA_KEYS = [
  'user', 'exercises', 'programs', 'activeProgramId', 'workoutDays', 'workoutExercises', 'workoutScheduleOverrides',
  'foods', 'mealTemplates', 'meals', 'mealItems', 'weightLogs', 'waterLogs',
  'workoutHistory', 'setHistory', 'activeSession', 'activeSets',
  'restTimerActive', 'restTimerSeconds', 'restTimerEndsAt',
] as const satisfies readonly (keyof AppState)[];

export type PersistedAppData = Pick<AppState, typeof PERSISTED_DATA_KEYS[number]>;

// Both hydration and import must preserve the live store's methods.
function pickPersistedData(candidate: unknown): Partial<PersistedAppData> {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return {};
  const data: Partial<PersistedAppData> = Object.fromEntries(PERSISTED_DATA_KEYS
    .filter(key => Object.hasOwn(candidate, key))
    .map(key => [key, (candidate as Record<string, unknown>)[key]]));
  if (Array.isArray(data.exercises)) {
    data.exercises = data.exercises.map(exercise => {
      const name = getEnglishExerciseName(exercise.id, exercise.name);
      return name === exercise.name ? exercise : { ...exercise, name };
    });
  }
  return data;
}

function expirePlannedMeals(meals: Meal[], today = toLocalDateKey(new Date())): Meal[] {
  return meals.map(meal => meal.date < today && meal.status === 'PLANNED'
    ? { ...meal, status: 'MISSED' }
    : meal);
}

function copyDayExercises(exercises: WorkoutExercise[], sourceDayId: string, targetDayId: string) {
  return exercises.filter(exercise => exercise.workout_day_id === sourceDayId && exercise.is_active !== false)
    .map(exercise => ({
      ...exercise, id: 'we-' + crypto.randomUUID(), workout_day_id: targetDayId,
      is_system: false, is_modified: true,
    }));
}

function validDayFields(fields: WorkoutDayFields) {
  return fields.name.trim() !== '' && Number.isInteger(fields.day_of_week)
    && fields.day_of_week >= 0 && fields.day_of_week <= 6;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: MOCK_USER,
      exercises: EXERCISE_CATALOG,
      programs: [SEED_PROGRAM],
      activeProgramId: null,
      workoutDays: SEED_WORKOUT_DAYS,
      workoutExercises: SEED_WORKOUT_EXERCISES,
      workoutScheduleOverrides: [],

      foods: SEED_FOODS,
      mealTemplates: SEED_MEAL_TEMPLATES,
      meals: SEED_MEALS,
      mealItems: SEED_MEAL_ITEMS,
      weightLogs: SEED_WEIGHT_LOGS,
      waterLogs: { [toLocalDateKey(new Date())]: 3200 },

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
        if (get().activeSession?.status !== 'IN_PROGRESS' || !Number.isFinite(seconds)
          || seconds < 0 || !Number.isFinite(new Date(deadline).getTime())) return;
        set({ restTimerActive: seconds > 0, restTimerSeconds: seconds, restTimerEndsAt: seconds > 0 ? deadline : null });
      },

      stopRestTimer: () => set({ restTimerActive: false, restTimerEndsAt: null }),
      resetRestTimer: () => {
        const state = get();
        if (state.restTimerActive) state.startRestTimer(state.restTimerSeconds);
      },

      // Workout
      startWorkout: (workoutDayId) => {
        const { activeSession, workoutDays, user } = get();
        if (activeSession) return;
        const day = workoutDays.find(entry => entry.id === workoutDayId);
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
              loaded_planned_exercises: [],
            },
          activeSets: [],
        });
      },

      endWorkout: () => {
        const { activeSession, activeSets } = get();
        if (!activeSession || activeSession.status !== 'IN_PROGRESS') return;

        const completedSets = activeSets.filter(s => s.status === 'COMPLETED');
        const sessionVolume = completedSets.reduce((acc, curr) => {
          const w = Number(curr.weight);
          const r = Number(curr.reps);
          if (isFinite(w) && isFinite(r) && w >= 0 && r >= 0) {
            return acc + (w * r);
          }
          return acc;
        }, 0);

        set({
          activeSession: {
            ...activeSession,
            end_time: new Date().toISOString(),
            status: 'REVIEWING',
            total_volume: Math.round(sessionVolume),
          },
          restTimerActive: false,
          restTimerEndsAt: null
        });
      },

      saveWorkout: () => {
        const { activeSession, activeSets, workoutHistory, setHistory } = get();
        if (!activeSession || activeSession.status !== 'REVIEWING') return;

        const completedSets = activeSets.filter(s => s.status === 'COMPLETED');

        const completedSession: WorkoutSession = {
          ...activeSession,
          status: 'COMPLETED'
        };

        set({
          workoutHistory: [...workoutHistory, completedSession],
          setHistory: [...setHistory, ...completedSets],
          activeSession: null,
          activeSets: [],
        });
      },

      discardWorkout: () => set({
        activeSession: null,
        activeSets: [],
        restTimerActive: false,
        restTimerEndsAt: null
      }),

      loadPlannedSets: (we) => {
          const { activeSession, activeSets } = get();
          if (!activeSession) return;

          if (activeSession.loaded_planned_exercises?.includes(we.id)) return;

        const exerciseId = getSessionExerciseId(activeSession, we);
        const historicalSets = get().getLastSessionSets(exerciseId, we.id);

        const newSets: WorkoutSet[] = Array.from({ length: we.planned_sets }).map((_, idx) => {
          let weight = 0;
          let reps = we.rep_range_max;

          if (historicalSets.length > idx && historicalSets[idx]) {
             weight = historicalSets[idx].weight;
             reps = historicalSets[idx].reps;
          }

          return {
            id: 'set-' + crypto.randomUUID(),
            session_id: activeSession.id,
            workout_exercise_id: we.id,
            ...(exerciseId !== we.exercise_id ? { exercise_id: exerciseId } : {}),
            set_number: idx + 1,
            weight,
            reps,
            status: 'PLANNED'
          };
        });

        set({
          activeSession: { ...activeSession, loaded_planned_exercises: [...(activeSession.loaded_planned_exercises ?? []), we.id] },
          activeSets: [...activeSets, ...newSets],
        });
      },

      applyProgressionSuggestion: (workoutExerciseId) => set((state) => {
        const plan = state.workoutExercises.find(exercise => exercise.id === workoutExerciseId);
        const suggestion = plan ? getProgressionSuggestion(plan, state) : null;
        if (!suggestion) return state;
        const repsById = new Map(suggestion.sets.map(set => [set.id, set.reps]));
        return { activeSets: state.activeSets.map(set => {
          const reps = repsById.get(set.id);
          return reps === undefined ? set : { ...set, weight: suggestion.weight, reps };
        }) };
      }),

      substituteWorkoutExercise: (slotId, exerciseId) => set((state) => {
        const { activeSession, activeSets, workoutExercises, exercises } = state;
        if (activeSession?.status !== 'IN_PROGRESS') return state;
        const slot = workoutExercises.find(entry => entry.id === slotId && entry.workout_day_id === activeSession.workout_day_id
          && entry.is_active !== false);
        if (!slot || getSessionExerciseId(activeSession, slot) === exerciseId
          || !exercises.some(exercise => exercise.id === exerciseId && (exercise.is_active !== false || exerciseId === slot.exercise_id))
          || activeSets.some(set => set.workout_exercise_id === slotId && set.status === 'COMPLETED')) return state;

        const replacement = exerciseId === slot.exercise_id ? undefined : exerciseId;
        const substitutions = { ...activeSession.exercise_substitutions, [slotId]: exerciseId };
        if (!replacement) delete substitutions[slotId];
        const previousSets = get().getLastSessionSets(exerciseId, slotId);
        return {
          activeSession: { ...activeSession, exercise_substitutions: substitutions },
          activeSets: activeSets.map(set => {
            if (set.workout_exercise_id !== slotId) return set;
            const previousSet = previousSets.find(previous => previous.set_number === set.set_number);
            return {
              ...set, exercise_id: replacement, status: 'PLANNED',
              weight: previousSet?.weight ?? 0, reps: previousSet?.reps ?? slot.rep_range_max,
            };
          }),
        };
      }),

      // Set Mutations
      addSet: (workoutExerciseId) => {
          const { activeSession, activeSets, workoutExercises } = get();
          if (!activeSession) return;
          const plan = workoutExercises.find(entry => entry.id === workoutExerciseId);
          const exerciseId = plan && getSessionExerciseId(activeSession, plan);

          const existingSets = activeSets.filter(s => s.workout_exercise_id === workoutExerciseId);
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
                     const prevFirstSet = historicalSets.find(s => s.set_number === 1) || historicalSets[0];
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
            ...(exerciseId && exerciseId !== plan?.exercise_id ? { exercise_id: exerciseId } : {}),
            set_number: existingSets.length + 1,
            weight: weight,
            reps: reps,
            is_extra: true,
            status: 'PLANNED' as const
          };

          const newSetsList = [...activeSets, newSet];
          let counter = 1;
          const renumbered = newSetsList.map(s => {
            if (s.workout_exercise_id === workoutExerciseId) {
              return { ...s, set_number: counter++ };
            }
            return s;
          });
          set({ activeSets: renumbered });
        },

        removeSet: (setId) => {
          const state = get();
          const targetSet = state.activeSets.find(s => s.id === setId);
          if (!targetSet) return;
          const filtered = state.activeSets.filter(s => s.id !== setId);
          let counter = 1;
          const renumbered = filtered.map(s => {
            if (s.workout_exercise_id === targetSet.workout_exercise_id) {
              return { ...s, set_number: counter++ };
            }
            return s;
          });
          set({ activeSets: renumbered });
        },

      duplicateSet: (setId) => {
        const { activeSession, activeSets } = get();
        if (!activeSession) return;

        const setToDup = activeSets.find(s => s.id === setId);
        if (!setToDup) return;

        const existingSets = activeSets.filter(s => s.workout_exercise_id === setToDup.workout_exercise_id);

        const newSet: WorkoutSet = {
          ...setToDup,
          id: 'set-' + crypto.randomUUID(),
          set_number: existingSets.length + 1,
          is_extra: true,
          status: 'PLANNED'
        };

        set({ activeSets: [...activeSets, newSet] });
      },

      updateSet: (setId, weight, reps) => set((state) => !isValidSetInput(weight, reps) ? state : ({
        activeSets: state.activeSets.map(s =>
          s.id === setId ? { ...s, weight, reps } : s
        )
      })),

      completeSet: (setId) => {
        if (get().activeSession?.status !== 'IN_PROGRESS') return;
        const { workoutExercises, activeSets: currentSets } = get();
        const setToComplete = currentSets.find(s => s.id === setId);
        if (!setToComplete || !isValidSetInput(setToComplete.weight, setToComplete.reps)) return;

        // Resolve the real exercise_id via workout_exercise mapping
        const weConfig = workoutExercises.find(we => we.id === setToComplete.workout_exercise_id);

        set((state) => ({
          activeSets: state.activeSets.map(s =>
            s.id === setId ? { ...s, status: 'COMPLETED' } : s
          )
        }));

        // Start rest timer after state is committed
        if (weConfig) {
          get().startRestTimer(weConfig.rest_seconds);
        }
      },

      uncompleteSet: (setId) => {
        set((state) => ({
          activeSets: state.activeSets.map(s =>
            s.id === setId ? { ...s, status: 'PLANNED' } : s
          )
        }));
      },

      // Nutrition & Progress Mutations
      logMealItem: (mealId, food, dateKey) => {
        const todayKey = toLocalDateKey(new Date());
        const loggedAt = dateKey === todayKey
          ? new Date().toISOString()
          : localDateKeyToVietnamNoonIso(dateKey);

        set((state) => ({
          mealItems: [
            ...state.mealItems,
            {
              id: 'mi-' + crypto.randomUUID(),
              meal_id: mealId,
              food_id: food.id,
              name: food.name,
              calories: food.calories_per_serving,
              protein: food.protein_per_serving,
              carbs: food.carbs_per_serving,
              fat: food.fat_per_serving,
              logged_at: loggedAt
            }
          ]
        }));
      },

      completeMeal: (mealId) => set((state) => ({
        meals: state.meals.map(m => m.id === mealId ? { ...m, status: 'CONSUMED' } : m)
      })),

      removeMealItem: (itemId) => set((state) => ({
        mealItems: state.mealItems.filter(mealItem => mealItem.id !== itemId)
      })),

      addWater: (ml, dateKey) => set((state) => ({
        waterLogs: {
          ...state.waterLogs,
          [dateKey]: (state.waterLogs[dateKey] || 0) + ml
        }
      })),

      logWeight: (weight) => set((state) => {
        const dateKey = toLocalDateKey(new Date());
        const newLogs = [...state.weightLogs];
        const existingIdx = newLogs.findIndex(wl => wl.date === dateKey);

        if (existingIdx !== -1) {
          // Same-day deduplication: update existing
          const existingLog = newLogs[existingIdx];
          if (existingLog) {
            newLogs[existingIdx] = { ...existingLog, weight };
          }
        } else {
          const newLog: WeightLog = {
            id: crypto.randomUUID(),
            user_id: state.user.id,
            date: dateKey,
            weight: weight
          };
          newLogs.push(newLog);
        }

        // Always sort ascending by date
        newLogs.sort((a, b) => a.date.localeCompare(b.date));

        return {
          weightLogs: newLogs,
          user: { ...state.user, current_weight: weight }
        };
      }),

      // Utilities
      getWaterForDate: (dateKey) => {
        const { waterLogs } = get();
        return waterLogs[dateKey] || 0;
      },

      getMealsForDate: (dateKey) => {
        const { meals, mealTemplates } = get();
        return meals.filter(m => m.date === dateKey).sort((a, b) => {
           const tA = mealTemplates.findIndex(t => t.id === a.template_id);
           const tB = mealTemplates.findIndex(t => t.id === b.template_id);
           return tA - tB;
        });
      },

      ensureMealsForDate: (dateKey) => {
        const { meals, mealTemplates } = get();
        const reconciledMeals = expirePlannedMeals(meals);

        const newMeals: Meal[] = [];

        for (const template of mealTemplates) {
          const exists = meals.some(
            m => m.template_id === template.id && m.date === dateKey
          );

          if (!exists) {
            newMeals.push({
              id: template.id + '-' + dateKey,
              user_id: template.user_id,
              date: dateKey,
              template_id: template.id,
              name: template.name,
              scheduled_time: template.scheduled_time,
              description: template.description,
              status: dateKey < toLocalDateKey(new Date()) ? 'MISSED' : 'PLANNED'
            });
          }
        }

        if (newMeals.length > 0 || reconciledMeals.some((meal, i) => meal !== meals[i])) {
          set({ meals: [...reconciledMeals, ...newMeals] });
        }
      },

      getLastSessionSets: (exerciseId, preferredSlotId) => {
        const { setHistory, workoutHistory, workoutExercises, user } = get();
        const weIds = new Set(workoutExercises.filter(we => we.exercise_id === exerciseId).map(we => we.id));
        const mappedSets = setHistory.filter(set => set.status === 'COMPLETED'
          && (set.exercise_id ? set.exercise_id === exerciseId : weIds.has(set.workout_exercise_id)));
        if (mappedSets.length === 0) return [];
        const sortedSessions = workoutHistory.filter(session => session.status === 'COMPLETED' && session.user_id === user.id).reverse()
          .sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time));
        for (const session of sortedSessions) {
          const sessionSets = mappedSets.filter(set => set.session_id === session.id);
          const slot = sessionSets.find(set => set.workout_exercise_id === preferredSlotId) ?? sessionSets[0];
          if (slot) return sessionSets.filter(set => set.workout_exercise_id === slot.workout_exercise_id)
            .sort((a, b) => a.set_number - b.set_number);
        }
        return [];
      },

      // Phase 7: Exercise Library & Program Actions
      addCustomExercise: (exercise) => set((state) => ({
        exercises: [...state.exercises, { ...exercise, id: 'ex-custom-' + crypto.randomUUID(), is_custom: true, is_active: true, is_system: false, is_modified: true }]
      })),

      updateExercise: (id, updates) => set((state) => ({
        exercises: state.exercises.map(e => e.id === id ? { ...e, ...updates, is_modified: true } : e)
      })),

      hideExercise: (id) => set((state) => ({
        exercises: state.exercises.map(e => e.id === id ? { ...e, is_active: false, is_modified: true } : e)
      })),

      createWorkoutProgram: (name, sourceId) => {
        const { programs, workoutDays, workoutExercises } = get();
        const source = programs.find(program => program.id === sourceId);
        if (!name.trim() || (sourceId && !source)) return;
        const id = 'prog-' + crypto.randomUUID();
        const program: WorkoutProgram = {
          ...source, id, name: name.trim(), phase: source?.phase ?? '', description: source?.description ?? '',
          is_archived: false, is_system: false, is_modified: true,
        };
        const copiedDays: WorkoutDay[] = [];
        const copiedExercises: WorkoutExercise[] = [];
        if (source) {
          for (const day of getProgramDays(workoutDays, source.id)) {
            const dayId = 'wd-' + crypto.randomUUID();
            copiedDays.push({ ...day, id: dayId, program_id: id, order_index: copiedDays.length, is_system: false, is_modified: true });
            copiedExercises.push(...copyDayExercises(workoutExercises, day.id, dayId));
          }
        }
        set({
          programs: [...programs, program],
          workoutDays: [...workoutDays, ...copiedDays],
          workoutExercises: [...workoutExercises, ...copiedExercises],
          ...(programs.some(item => !item.is_archived) ? {} : { activeProgramId: id }),
        });
        return id;
      },

      renameWorkoutProgram: (programId, name) => set((state) => !name.trim() ? state : ({
        programs: state.programs.map(program => program.id === programId
          ? { ...program, name: name.trim(), is_modified: true } : program),
      })),

      selectWorkoutProgram: (programId) => set((state) => state.programs.some(program => program.id === programId && !program.is_archived)
        ? { activeProgramId: programId } : state),

      removeWorkoutProgram: (programId) => set((state) => {
        const program = state.programs.find(entry => entry.id === programId);
        if (!program) return state;
        const activeProgramId = state.activeProgramId === programId ? null : state.activeProgramId;
        if (shouldArchiveWorkoutProgram(program, state.workoutDays, state.workoutHistory, state.activeSession)) {
          return {
            programs: state.programs.map(entry => entry.id === programId ? { ...entry, is_archived: true, is_modified: true } : entry),
            activeProgramId,
          };
        }
        const dayIds = new Set(getProgramDays(state.workoutDays, programId, true).map(day => day.id));
        return {
          programs: state.programs.filter(entry => entry.id !== programId),
          workoutDays: state.workoutDays.filter(day => !dayIds.has(day.id)),
          workoutExercises: state.workoutExercises.filter(exercise => !dayIds.has(exercise.workout_day_id)),
          workoutScheduleOverrides: state.workoutScheduleOverrides.filter(entry => !dayIds.has(entry.workout_day_id)),
          activeProgramId,
        };
      }),

      restoreWorkoutProgram: (programId) => set((state) => ({
        programs: state.programs.map(program => program.id === programId
          ? { ...program, is_archived: false, is_modified: true } : program),
      })),

      addWorkoutDay: (programId, fields) => set((state) => {
        if (!validDayFields(fields) || !state.programs.some(program => program.id === programId && !program.is_archived)) return state;
        const order = getProgramDays(state.workoutDays, programId, true);
        const lastOrder = order.at(-1)?.order_index ?? order.length - 1;
        return { workoutDays: [...state.workoutDays, {
          ...fields, name: fields.name.trim(), id: 'wd-' + crypto.randomUUID(), program_id: programId,
          order_index: lastOrder + 1, is_active: true, is_system: false, is_modified: true,
        }] };
      }),

      updateWorkoutDay: (dayId, fields) => set((state) => {
        const day = state.workoutDays.find(entry => entry.id === dayId);
        if (!day || !validDayFields(fields)) return state;
        const name = fields.name.trim();
        return {
          workoutDays: state.workoutDays.map(entry => entry.id === dayId ? { ...entry, ...fields, name, is_modified: true } : entry),
          ...(day.name === name ? {} : {
            workoutHistory: state.workoutHistory.map(session => session.workout_day_id === dayId && !session.workout_day_name
              ? { ...session, workout_day_name: day.name } : session),
          }),
        };
      }),

      cloneWorkoutDay: (dayId) => set((state) => {
        const source = state.workoutDays.find(day => day.id === dayId && day.is_active !== false);
        if (!source) return state;
        const order = getProgramDays(state.workoutDays, source.program_id, true);
        const lastOrder = order.at(-1)?.order_index ?? order.length - 1;
        const id = 'wd-' + crypto.randomUUID();
        return {
          workoutDays: [...state.workoutDays, {
            ...source, id, name: source.name + ' (bản sao)', order_index: lastOrder + 1, is_system: false, is_modified: true,
          }],
          workoutExercises: [...state.workoutExercises, ...copyDayExercises(state.workoutExercises, dayId, id)],
        };
      }),

      moveWorkoutDay: (dayId, direction) => set((state) => {
        const target = state.workoutDays.find(day => day.id === dayId && day.is_active !== false);
        if (!target) return state;
        const days = getProgramDays(state.workoutDays, target.program_id);
        const from = days.findIndex(day => day.id === dayId);
        const to = from + direction;
        if (!days[from] || !days[to]) return state;
        days.splice(from, 1);
        days.splice(to, 0, target);
        const order = new Map(days.map((day, index) => [day.id, index]));
        return { workoutDays: state.workoutDays.map(day => {
          const index = order.get(day.id);
          return index === undefined ? day : { ...day, order_index: index, is_modified: true };
        }) };
      }),

      setWorkoutDayArchived: (dayId, archived) => set((state) => ({
        workoutDays: state.workoutDays.map(day => day.id === dayId
          ? { ...day, is_active: !archived, is_modified: true } : day),
      })),

      setWorkoutScheduleMode: (programId, mode) => set((state) => ({
        programs: state.programs.map(program => program.id === programId && !program.is_archived
          ? { ...program, schedule_mode: mode, is_modified: true } : program),
      })),

      rescheduleWorkoutDay: (override) => {
        const { workoutDays, programs, workoutScheduleOverrides } = get();
        const day = workoutDays.find(entry => entry.id === override.workout_day_id && entry.is_active !== false);
        const program = programs.find(entry => entry.id === day?.program_id && !entry.is_archived);
        if (!day || !program || program.schedule_mode === 'rotation'
          || getWorkoutDateWeekday(override.from_date) !== day.day_of_week
          || getWorkoutDateWeekday(override.to_date) === undefined || override.to_date < toLocalDateKey(new Date())
          || override.to_date === override.from_date) return false;
        set({ workoutScheduleOverrides: [
          ...workoutScheduleOverrides.filter(entry => entry.workout_day_id !== day.id || entry.from_date !== override.from_date),
          override,
        ] });
        return true;
      },

      cancelWorkoutReschedule: (dayId, fromDate) => set((state) => ({
        workoutScheduleOverrides: state.workoutScheduleOverrides.filter(entry => entry.workout_day_id !== dayId || entry.from_date !== fromDate),
      })),

      addExerciseToDay: (dayId, details) => set((state) => {
        const activeForDay = state.workoutExercises
          .filter(we => we.workout_day_id === dayId && we.is_active !== false)
          .sort((a, b) => a.order_index - b.order_index);
        const activeIdsToNewIndex = new Map(activeForDay.map((we, idx) => [we.id, idx]));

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
          is_modified: true,
        };

        if (!isValidWorkoutPlan(newExercise) || (newExercise.fallback_exercise_id !== undefined
          && !getWorkoutFallbackExercise(newExercise, state.exercises))) return state;

        const updatedExercises = state.workoutExercises.map(we => {
          if (we.workout_day_id === dayId && we.is_active !== false) {
            return { ...we, order_index: activeIdsToNewIndex.get(we.id)! };
          }
          return we;
        });

        return {
          workoutExercises: [...updatedExercises, newExercise]
        };
      }),

      removeExerciseFromDay: (weId) => set((state) => ({
        workoutExercises: state.workoutExercises.map(we => we.id === weId ? { ...we, is_active: false, is_modified: true } : we)
      })),

      updateWorkoutExercise: (weId, updates) => set((state) => ({
        workoutExercises: state.workoutExercises.map(we => {
          if (we.id !== weId) return we;
          const next = { ...we, ...updates };
          if (!isValidWorkoutPlan(next)) return we;
          const fallbackChanged = next.fallback_exercise_id !== we.fallback_exercise_id || next.exercise_id !== we.exercise_id;
          if (fallbackChanged && next.fallback_exercise_id !== undefined && !getWorkoutFallbackExercise(next, state.exercises)) return we;
          return { ...next, is_modified: true };
        })
      })),

      reorderExercises: (dayId, orderedIds) => set((state) => {
        const updated = state.workoutExercises.map(we => {
          if (we.workout_day_id !== dayId) return we;
          const newIndex = orderedIds.indexOf(we.id);
          return newIndex !== -1 ? { ...we, order_index: newIndex, is_modified: true } : we;
        });
        return { workoutExercises: updated };
      }),

      // Phase 9 Actions
      updateUser: (updates) => set((state) => ({ user: { ...state.user, ...updates } })),
      importState: (candidateState) => {
        const data = pickPersistedData(candidateState);
        if (Array.isArray(data.exercises)) {
          data.exercises = syncSeedCollection(data.exercises, EXERCISE_CATALOG).data;
        }
        set(data);
      },
      resetApp: () => set(() => ({
        user: MOCK_USER,
        exercises: EXERCISE_CATALOG,
        programs: [SEED_PROGRAM],
        activeProgramId: null,
        workoutDays: SEED_WORKOUT_DAYS,
        workoutExercises: SEED_WORKOUT_EXERCISES,
        workoutScheduleOverrides: [],
        foods: SEED_FOODS,
        mealTemplates: SEED_MEAL_TEMPLATES,
        meals: SEED_MEALS,
        mealItems: SEED_MEAL_ITEMS,
        weightLogs: SEED_WEIGHT_LOGS,
        waterLogs: { [toLocalDateKey(new Date())]: 3200 },
        workoutHistory: [],
        setHistory: [],
        activeSession: null,
        activeSets: [],
        restTimerActive: false,
        restTimerEndsAt: null,
        restTimerSeconds: 90
      }))
    }),
    {
      name: 'pulse-kinetic-storage',
      version: 4,
      // Cloud drafts are managed separately by account. Keep the offline
      // tracker snapshot independent even when both modes use the same origin.
      ...(import.meta.env.VITE_PERSONAL_TRACKER_CLOUD === 'true' && {
        storage: createJSONStorage<Partial<PersistedAppData>>(() => ({ getItem: () => null, setItem: () => {}, removeItem: () => {} })),
        skipHydration: true,
      }),
      migrate: migratePersistedState,
      merge: (persistedState, currentState) => {
        const merged = { ...currentState, ...pickPersistedData(persistedState) };
        return {
          ...merged,
          ...syncSeedData(merged),
          meals: expirePlannedMeals(merged.meals),
        };
      },
      partialize: (state) => ({
        user: state.user,
        foods: state.foods,
        exercises: state.exercises,
        programs: state.programs,
        activeProgramId: state.activeProgramId,
        workoutDays: state.workoutDays,
        workoutExercises: state.workoutExercises,
        workoutScheduleOverrides: state.workoutScheduleOverrides,
        workoutHistory: state.workoutHistory,
        setHistory: state.setHistory,
        activeSession: state.activeSession,
        activeSets: state.activeSets,
        mealTemplates: state.mealTemplates,
        meals: state.meals,
        mealItems: state.mealItems,
        weightLogs: state.weightLogs,
        waterLogs: state.waterLogs,
        restTimerActive: state.restTimerActive,
        restTimerSeconds: state.restTimerSeconds,
        restTimerEndsAt: state.restTimerEndsAt
      })
    }
  )
);

function syncSeedCollection<T extends { id: string; is_system?: boolean; is_modified?: boolean }>(
  persistedList: T[], seedList: T[],
): { updated: boolean; data: T[] } {
  const byId = new Map(persistedList.map(item => [item.id, item]));
  let updated = false;
  const data = seedList.map(seed => {
    const existing = byId.get(seed.id);
    byId.delete(seed.id);
    if (existing && (existing.is_system !== true || existing.is_modified !== false)) return existing;
    if (!existing || JSON.stringify(existing) !== JSON.stringify(seed)) updated = true;
    return { ...seed };
  });
  data.push(...byId.values());
  return updated || data.length !== persistedList.length
    ? { updated: true, data }
    : { updated: false, data: persistedList };
}

function syncSeedData(state: AppState): Partial<AppState> {
  const ex = syncSeedCollection(state.exercises, EXERCISE_CATALOG);
  const prog = syncSeedCollection(state.programs, [SEED_PROGRAM]);
  const days = syncSeedCollection(state.workoutDays, SEED_WORKOUT_DAYS);
  const we = syncSeedCollection(state.workoutExercises, SEED_WORKOUT_EXERCISES);
  const foods = syncSeedCollection(state.foods, SEED_FOODS);
  const mt = syncSeedCollection(state.mealTemplates, SEED_MEAL_TEMPLATES);

  const hasUpdate = ex.updated || prog.updated || days.updated || we.updated || foods.updated || mt.updated;

  if (!hasUpdate) return {};

  return {
    ...(ex.updated && { exercises: ex.data }),
    ...(prog.updated && { programs: prog.data }),
    ...(days.updated && { workoutDays: days.data }),
    ...(we.updated && { workoutExercises: we.data }),
    ...(foods.updated && { foods: foods.data }),
    ...(mt.updated && { mealTemplates: mt.data })
  };
}


function migratePersistedState(raw: unknown, version: number): Partial<PersistedAppData> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const data: Record<string, unknown> = structuredClone(raw) as Record<string, unknown>;
  const today = toLocalDateKey(new Date());
  if (version === 0 && data.user && typeof data.user === 'object') {
    const user = data.user as Record<string, unknown>;
    user.height ??= 175;
    user.goal_type ??= 'Maintenance';
    user.weight_unit ??= 'kg';
    user.energy_unit ??= 'kcal';
  }
  if (version < 2 && Array.isArray(data.meals)) {
    const templates = new Map<string, Record<string, unknown>>();
    if (Array.isArray(data.mealTemplates)) {
      for (const template of data.mealTemplates as Record<string, unknown>[]) {
        templates.set(String(template.id), template);
      }
    }
    data.meals = (data.meals as Record<string, unknown>[]).map(meal => {
      if (meal.date !== undefined && meal.template_id !== undefined) return meal;
      const templateId = `mt-${meal.id}`;
      if (!templates.has(templateId)) {
        templates.set(templateId, {
          id: templateId, user_id: meal.user_id, name: meal.name,
          scheduled_time: meal.scheduled_time, description: meal.description,
          is_system: false, is_modified: true,
        });
      }
      return { ...meal, date: meal.date ?? today, template_id: meal.template_id ?? templateId };
    });
    data.mealTemplates = [...templates.values()];
  }
  if (version < 3 && typeof data.dailyWater === 'number') {
    const logs = data.waterLogs && typeof data.waterLogs === 'object'
      ? data.waterLogs as Record<string, number> : {};
    data.waterLogs = { ...logs, [today]: logs[today] ?? data.dailyWater };
  }
  if (version < 4) {
    const catalogs = {
      exercises: EXERCISE_CATALOG, programs: [SEED_PROGRAM], workoutDays: SEED_WORKOUT_DAYS,
      workoutExercises: SEED_WORKOUT_EXERCISES, foods: SEED_FOODS, mealTemplates: SEED_MEAL_TEMPLATES,
    };
    for (const [key, seeds] of Object.entries(catalogs)) {
      const items = data[key];
      if (!Array.isArray(items)) continue;
      const seedIds = new Set(seeds.map(item => item.id));
      data[key] = (items as Record<string, unknown>[]).map(item => ({
        ...item,
        is_system: typeof item.is_system === 'boolean' ? item.is_system : seedIds.has(String(item.id)),
        // Missing metadata cannot prove an old item was never customized.
        is_modified: typeof item.is_modified === 'boolean' ? item.is_modified : true,
      }));
    }
    if (data.foods === undefined) data.foods = structuredClone(SEED_FOODS);
  }
  return pickPersistedData(data);
}
