import { expect, it } from 'vitest';
import { getOrderedWorkoutExercises } from '@/src/features/workout/model/workout-order';
import type { SetStatus } from '@/src/features/tracker/model/types';

const first = { id: 'first', order_index: 0 };
const second = { id: 'second', order_index: 1 };
const third = { id: 'third', order_index: 2 };
const fourth = { id: 'fourth', order_index: 3 };
const fifth = { id: 'fifth', order_index: 4 };

function setFor(exercise: { id: string }, status: SetStatus) {
  return { workout_exercise_id: exercise.id, status };
}

it('keeps unloaded and pending exercises first and preserves plan order in both groups', () => {
  const exercises = [fourth, third, second, first, fifth];
  const loaded = [first.id, third.id, fourth.id, fifth.id];
  const sets = [
    setFor(first, 'COMPLETED'),
    setFor(first, 'SKIPPED'),
    setFor(third, 'COMPLETED'),
    setFor(third, 'PLANNED'),
    setFor(fourth, 'SKIPPED')
  ];

  expect(getOrderedWorkoutExercises(exercises, loaded, sets)).toEqual([
    second,
    third,
    first,
    fourth,
    fifth
  ]);
  expect(exercises).toEqual([fourth, third, second, first, fifth]);
});

it('puts an exercise back in its plan position when a set is reopened', () => {
  const exercises = [first, second, third];
  const loaded = exercises.map(({ id }) => id);
  const otherSets = [setFor(second, 'PLANNED'), setFor(third, 'PLANNED')];

  expect(
    getOrderedWorkoutExercises(exercises, loaded, [
      setFor(first, 'COMPLETED'),
      ...otherSets
    ])
  ).toEqual([second, third, first]);
  expect(
    getOrderedWorkoutExercises(exercises, loaded, [
      setFor(first, 'PLANNED'),
      ...otherSets
    ])
  ).toEqual(exercises);
});

it('keeps plan order for older drafts that do not track loaded exercises', () => {
  expect(
    getOrderedWorkoutExercises([second, first], undefined, [
      setFor(first, 'COMPLETED')
    ])
  ).toEqual([first, second]);
});
