import { describe, expect, it } from 'vitest';
import { EXERCISE_CATALOG } from '@/src/features/tracker/model/seed';
import { useTrackerStore } from '@/src/features/tracker/model/tracker-store';
import {
  createBackupPayload,
  validateImportPayload
} from '@/src/features/tracker/model/data-management';
import {
  STARTER_EQUIPMENT,
  STARTER_FREQUENCIES,
  STARTER_GOALS,
  getStarterChoices,
  getStarterPlanIssue,
  suggestStarterPlan,
  type StarterPlanPreferences
} from '@/src/features/workout/model/starter-plan';

const equipmentOptions = Object.keys(
  STARTER_EQUIPMENT
) as StarterPlanPreferences['equipment'][];

const preferences = {
  frequency: 3,
  goal: 'Lean Bulk',
  equipment: 'dumbbells'
} as const;
const names = {
  2: ['Toàn thân A', 'Toàn thân B'],
  3: ['Toàn thân A', 'Toàn thân B', 'Toàn thân C'],
  4: ['Thân trên A', 'Thân dưới A', 'Thân trên B', 'Thân dưới B'],
  5: ['Thân trên A', 'Thân dưới A', 'Thân trên B', 'Thân dưới B', 'Toàn thân C']
};
const catalog = new Map(EXERCISE_CATALOG.map((entry) => [entry.id, entry]));

describe('starter plans', () => {
  it.each(equipmentOptions)(
    'uses active exercises suited to %s for every frequency and goal',
    (equipment) => {
      for (const frequency of STARTER_FREQUENCIES) {
        for (const { value: goal } of STARTER_GOALS) {
          const plan = suggestStarterPlan(
            { frequency, goal, equipment },
            EXERCISE_CATALOG
          );
          expect(plan?.days).toHaveLength(frequency);
          expect(plan!.days.map((day) => day.name)).toEqual(names[frequency]);
          expect(getStarterPlanIssue(plan!, EXERCISE_CATALOG)).toBeUndefined();
          for (const day of plan!.days) {
            const exercises = day.exercises.map((slot) =>
              catalog.get(slot.exercise_id)!
            );
            expect(
              new Set(day.exercises.map((slot) => slot.rep_range_min)).size
            ).toBeGreaterThan(1);
            expect(
              day.exercises.every(
                (slot) =>
                  slot.planned_sets > 0 &&
                  slot.rep_range_min <= slot.rep_range_max
              )
            ).toBe(true);
            expect(
              exercises.every(
                (entry) => entry && !/Pullups|Chin-Up|To_A_Bench/.test(entry.id)
              )
            ).toBe(true);

            expect(exercises.length).toBeGreaterThanOrEqual(2);
            expect(new Set(exercises.map((exercise) => exercise.id)).size).toBe(
              exercises.length
            );
            expect(
              exercises.every((exercise) => exercise.is_active !== false)
            ).toBe(true);
            if (equipment === 'bodyweight') {
              expect(
                exercises.every(
                  (exercise) =>
                    exercise.equipment === 'Trọng lượng cơ thể' ||
                    exercise.id === 'ex-freedb-Bodyweight_Walking_Lunge'
                )
              ).toBe(true);
            }
            if (equipment === 'dumbbells') {
              expect(
                exercises.every((exercise) =>
                  ['Tạ đơn', 'Trọng lượng cơ thể'].includes(
                    exercise.equipment ?? ''
                  )
                )
              ).toBe(true);
            }
          }
        }
      }
    }
  );

  it('varies the prescription by goal and by role within a session', () => {
    const plans = STARTER_GOALS.map(({ value: goal }) =>
      suggestStarterPlan({ ...preferences, goal }, EXERCISE_CATALOG)!
    );
    expect(
      new Set(plans.map((plan) => JSON.stringify(plan.days[0]!.exercises))).size
    ).toBe(3);
    expect(plans[0]!.days[0]!.exercises[0]).toMatchObject({
      exercise_id: 'ex-freedb-Dumbbell_Squat',
      planned_sets: 3,
      rep_range_min: 8,
      rep_range_max: 12,
      rest_seconds: 90
    });
    expect(plans[0]!.days[0]!.exercises.at(-1)).toMatchObject({
      planned_sets: 2,
      rep_range_min: 12,
      rep_range_max: 15,
      rest_seconds: 45
    });
  });

  it('offers only compatible alternatives and never substitutes missing equipment', () => {
    const first = 'ex-freedb-Dumbbell_Squat';
    const second = 'ex-freedb-Plie_Dumbbell_Squat';
    const available = EXERCISE_CATALOG.map((ex) =>
      ex.id === first ? { ...ex, is_active: false } : ex
    );
    expect(
      getStarterChoices('dumbbells', 'squat', EXERCISE_CATALOG).map((e) => e.id)
    ).toEqual([first, second]);
    expect(
      getStarterChoices('dumbbells', 'squat', available, [second])
    ).toEqual([]);
    expect(
      suggestStarterPlan(preferences, available)?.days[0]?.exercises[0]
        ?.exercise_id
    ).toBe(second);
    expect(suggestStarterPlan(preferences, [])).toBeNull();
    expect(
      suggestStarterPlan(
        preferences,
        available.map((ex) =>
          ex.id === second ? { ...ex, equipment: 'Máy' } : ex
        )
      )
    ).toBeNull();
    const noGear = getStarterChoices('bodyweight', 'leg', EXERCISE_CATALOG);
    expect(noGear.map((ex) => ex.id)).toEqual([
      'ex-freedb-Bodyweight_Squat',
      'ex-freedb-Bodyweight_Walking_Lunge'
    ]);
  });

  it.each([
    { planned_sets: 0 },
    { planned_sets: 21 },
    { planned_sets: 1.5 },
    { rep_range_min: 0 },
    { rep_range_min: 13 },
    { rep_range_max: 101 },
    { rep_range_min: NaN },
    { rep_range_max: 7.5 },
    { exercise_id: 'ex-squat' },
    { exercise_id: 'ex-freedb-Pushups' },
    { exercise_id: 'missing' }
  ])('rejects invalid edits without partial writes %j', (patch) => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
    const before = useTrackerStore.getState();
    const plan = suggestStarterPlan(preferences, before.exercises)!;
    Object.assign(plan.days[0]!.exercises[0]!, patch);
    expect(getStarterPlanIssue(plan, before.exercises)).toMatchObject({
      dayIndex: 0,
      slotIndex: 0
    });
    expect(before.createStarterProgram(plan)).toBeUndefined();
    expect(useTrackerStore.getState()).toBe(before);
  });

  it('checks stale, duplicate and missing slots again at save time', () => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
    const store = useTrackerStore.getState;
    const plan = suggestStarterPlan(preferences, store().exercises)!;
    const day = plan.days[0]!;
    const duplicate = { ...day.exercises[0]! };
    day.exercises[1] = duplicate;
    expect(store().createStarterProgram(plan)).toBeUndefined();
    const fresh = suggestStarterPlan(preferences, store().exercises)!;
    const incomplete = structuredClone(fresh);
    incomplete.days.at(-1)!.exercises.pop();
    expect(store().createStarterProgram(incomplete)).toBeUndefined();
    store().hideExercise(duplicate.exercise_id);
    const before = store();
    expect(store().createStarterProgram(fresh)).toBeUndefined();
    expect(store()).toBe(before);
    fresh.days[0]!.exercises[0]!.exercise_id = 'ex-freedb-Plie_Dumbbell_Squat';
    expect(store().createStarterProgram(fresh)).toBeDefined();
  });

  it('preserves the existing active workout while saving a new plan', () => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
    const store = useTrackerStore.getState;
    store().startWorkout(store().workoutDays[0]!.id);
    const before = store();
    const plan = suggestStarterPlan(preferences, store().exercises)!;
    expect(store().createStarterProgram(plan)).toBeDefined();
    expect(store().activeSession).toBe(before.activeSession);
    expect(store().activeSets).toBe(before.activeSets);
  });

  it('rejects invalid program and day metadata before modifying the tracker', () => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
    const state = useTrackerStore.getState();
    const plan = suggestStarterPlan(preferences, state.exercises)!;
    expect(state.createStarterProgram({ ...plan, name: ' ' })).toBeUndefined();
    for (const patch of [
      { name: '' },
      { day_of_week: NaN },
      { day_of_week: 7 },
      { day_of_week: -1 }
    ]) {
      const copy = structuredClone(plan);
      Object.assign(copy.days[1]!, patch);
      expect(state.createStarterProgram(copy)).toBeUndefined();
    }
    expect(useTrackerStore.getState()).toBe(state);
  });

  it('keeps the new rep range separate from previous performance of the same exercise', () => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
    const store = useTrackerStore.getState;
    const first = store().createStarterProgram(
      suggestStarterPlan(preferences, store().exercises)!
    )!;
    const oldSlot = store().workoutExercises.find(
      (item) => item.workout_day_id === first.firstDayId
    )!;
    store().startWorkout(first.firstDayId);
    store().loadPlannedSets(oldSlot);
    const set = store().activeSets[0]!;
    store().updateSet(set.id, 12, 15);
    store().completeSet(set.id);
    store().endWorkout();

    const plan = suggestStarterPlan(preferences, store().exercises)!;
    Object.assign(plan.days[0]!.exercises[0]!, {
      rep_range_min: 6,
      rep_range_max: 9
    });
    const next = store().createStarterProgram(plan)!;
    const slot = store().workoutExercises.find(
      (item) => item.workout_day_id === next.firstDayId
    )!;
    store().startWorkout(next.firstDayId);
    store().loadPlannedSets(slot);
    expect(slot).toMatchObject({ rep_range_min: 6, rep_range_max: 9 });
    expect(store().activeSets[0]).toMatchObject({ weight: 12, reps: 15 });
    expect(store().activeSets[1]).toMatchObject({ weight: 0, reps: 9 });
  });

  it('saves an editable rotation, starts its first day and survives backup validation', () => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
    const store = useTrackerStore.getState;
    const before = structuredClone(createBackupPayload(store()).data);
    const plan = suggestStarterPlan(preferences, store().exercises)!;
    const edits = {
      exercise_id: 'ex-freedb-Plie_Dumbbell_Squat',
      planned_sets: 4,
      rep_range_min: 6,
      rep_range_max: 9
    };
    Object.assign(plan.days[0]!.exercises[0]!, edits);
    plan.days[2]!.exercises[1]!.planned_sets = 5;
    const created = store().createStarterProgram(plan);
    expect(store().programs).toHaveLength(before.programs.length + 1);
    expect(store().programs.slice(0, -1)).toEqual(before.programs);
    expect(store().workoutDays.slice(0, before.workoutDays.length)).toEqual(
      before.workoutDays
    );
    expect(
      store().workoutExercises.slice(0, before.workoutExercises.length)
    ).toEqual(before.workoutExercises);
    expect(store().workoutHistory).toEqual(before.workoutHistory);
    expect(store().activeSession).toBeFalsy();
    const restored = validateImportPayload(
      JSON.stringify(createBackupPayload(store()))
    );
    expect(restored.success).toBe(true);
    if (!restored.success) throw Error(restored.error);
    const days = restored.data.workoutDays.filter(
      (day) => day.program_id === created?.programId
    );
    expect(days.map((day) => day.name)).toEqual(names[3]);
    for (const [index, day] of days.entries()) {
      const slots = restored.data.workoutExercises.filter(
        (slot) => slot.workout_day_id === day.id
      );
      expect(slots).toHaveLength(plan.days[index]!.exercises.length);
      slots.forEach((slot, i) => {
        const expected = plan.days[index]!.exercises[i]!;
        expect(slot).toMatchObject({
          exercise_id: expected.exercise_id,
          planned_sets: expected.planned_sets,
          rep_range_min: expected.rep_range_min,
          rep_range_max: expected.rep_range_max,
          rest_seconds: expected.rest_seconds,
          order_index: i
        });
        expect(slot).not.toHaveProperty('movement');
      });
    }
    store().importState(restored.data);
    expect(created).toBeDefined();
    expect(store().activeProgramId).toBe(created?.programId);
    expect(
      store().programs.find((program) => program.id === created?.programId)
        ?.schedule_mode
    ).toBe('rotation');
    store().startWorkout(created!.firstDayId);
    const slot = store().workoutExercises.find(
      (exercise) => exercise.workout_day_id === created?.firstDayId
    )!;
    expect(slot).toMatchObject(edits);
    store().loadPlannedSets(slot);
    expect(store().activeSets.map((set) => set.reps)).toEqual([9, 9, 9, 9]);
    expect(store().activeSets).toHaveLength(slot.planned_sets);
    expect(
      validateImportPayload(JSON.stringify(createBackupPayload(store())))
        .success
    ).toBe(true);
  });
});
