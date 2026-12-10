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
  suggestStarterPlan,
  type StarterPlanPreferences
} from '@/src/features/workout/model/starter-plan';

const equipmentOptions = Object.keys(
  STARTER_EQUIPMENT
) as StarterPlanPreferences['equipment'][];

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
          for (const day of plan!.days) {
            expect(day.exercises.length).toBeGreaterThanOrEqual(2);
            expect(
              new Set(day.exercises.map((exercise) => exercise.id)).size
            ).toBe(day.exercises.length);
            expect(
              day.exercises.every((exercise) => exercise.is_active !== false)
            ).toBe(true);
            if (equipment === 'bodyweight') {
              expect(
                day.exercises.every(
                  (exercise) =>
                    exercise.equipment === 'Trọng lượng cơ thể' ||
                    exercise.id === 'ex-freedb-Bodyweight_Walking_Lunge'
                )
              ).toBe(true);
            }
            if (equipment === 'dumbbells') {
              expect(
                day.exercises.every((exercise) =>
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

  it('saves an editable rotation, starts its first day and survives backup validation', () => {
    useTrackerStore.setState(useTrackerStore.getInitialState(), true);
    const store = useTrackerStore.getState;
    const created = store().createStarterProgram({
      frequency: 3,
      goal: 'Lean Bulk',
      equipment: 'dumbbells'
    });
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
    store().loadPlannedSets(slot);
    expect(store().activeSets).toHaveLength(slot.planned_sets);
    expect(
      validateImportPayload(JSON.stringify(createBackupPayload(store())))
        .success
    ).toBe(true);
  });
});
