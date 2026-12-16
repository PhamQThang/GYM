import { expect, it } from 'vitest';
import {
  validateImportPayload,
  createBackupPayload
} from '@/src/features/tracker/model/data-management';
import { useTrackerStore } from '@/src/features/tracker/model/tracker-store';
import { getWorkoutAdherence } from '@/src/features/workout/model/workout-adherence';

it('keeps 4 of 6 planned sets (67%) after saving, changing the plan and reopening the backup', () => {
  const store = useTrackerStore.getState;
  useTrackerStore.setState(useTrackerStore.getInitialState(), true);
  const dayId = 'day-push';
  const daySlots = store()
    .workoutExercises.filter((slot) => slot.workout_day_id === dayId)
    .slice(0, 2)
    .map((slot) => ({ ...slot, planned_sets: 3 }));
  useTrackerStore.setState({
    workoutExercises: [
      ...store().workoutExercises.filter(
        (slot) => slot.workout_day_id !== dayId
      ),
      ...daySlots
    ]
  });
  store().startWorkout(dayId);
  for (const slot of daySlots) store().loadPlannedSets(slot);
  for (const set of store().activeSets.slice(0, 4)) store().completeSet(set.id);
  store().removeSet(store().activeSets.at(-1)!.id);
  store().duplicateSet(store().activeSets[0]!.id);
  store().completeSet(store().activeSets.at(-1)!.id);
  store().endWorkout();

  const expected = { planned: 6, completed: 4, percent: 67 };
  expect(
    getWorkoutAdherence(store().activeSession!, store().activeSets)
  ).toEqual(expected);
  store().saveWorkout();
  store().updateWorkoutExercise(daySlots[0]!.id, { planned_sets: 2 });
  expect(store().setHistory).toHaveLength(5);
  expect(
    getWorkoutAdherence(store().workoutHistory[0]!, store().setHistory)
  ).toEqual(expected);

  const restored = validateImportPayload(
    JSON.stringify(createBackupPayload(store()))
  );
  if (!restored.success) throw new Error(restored.error);
  expect(
    getWorkoutAdherence(
      restored.data.workoutHistory[0]!,
      restored.data.setHistory
    )
  ).toEqual(expected);
  expect(
    getWorkoutAdherence(
      { ...restored.data.workoutHistory[0]!, planned_set_counts: undefined },
      restored.data.setHistory
    )
  ).toBeNull();
});
