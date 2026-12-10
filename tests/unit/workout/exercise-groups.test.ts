import { describe, expect, it } from 'vitest';
import {
  filterExerciseGroups,
  groupExercisesByMuscle,
  searchExercises
} from '@/src/features/workout/model/exercise-groups';
import { getEnglishExerciseName } from '@/src/features/workout/model/exercise-names';
import {
  EXERCISE_CATALOG,
  SEED_EXERCISES
} from '@/src/features/tracker/model/seed';

describe('exercise picker muscle groups', () => {
  it('groups all seed exercises by primary muscle while keeping the original entries', () => {
    const groups = groupExercisesByMuscle(SEED_EXERCISES);

    expect(
      groups.map(({ id, exercises }) => [
        id,
        exercises.map((exercise) => exercise.id)
      ])
    ).toEqual([
      ['chest', ['ex-bench', 'ex-incline-smith', 'ex-pec-deck']],
      ['back', ['ex-lat-pulldown', 'ex-cable-row']],
      ['shoulders', ['ex-ohp', 'ex-lat-raise']],
      ['arms', ['ex-cable-curl', 'ex-tri-ext']],
      [
        'legs',
        ['ex-squat', 'ex-leg-press', 'ex-leg-curl', 'ex-rdl', 'ex-calf-raise']
      ]
    ]);
    expect(groups[0]?.exercises[0]).toBe(SEED_EXERCISES[0]);
  });

  it('handles custom and imported muscle names and skips hidden exercises', () => {
    const groups = groupExercisesByMuscle([
      { name: 'Front raise', primary_muscle: 'Anterior deltoids' },
      { name: 'Đẩy hông', primary_muscle: 'MÔNG' },
      { name: 'Plank', primary_muscle: 'Bụng xéo' },
      { name: 'Clean', primary_muscle: 'Full-body' },
      { name: 'Bài tự tạo', primary_muscle: 'Nhãn riêng' },
      { name: 'Bài ẩn', primary_muscle: 'Ngực', is_active: false }
    ]);

    expect(
      groups.map((group) => [
        group.id,
        group.exercises.map((exercise) => exercise.name)
      ])
    ).toEqual([
      ['shoulders', ['Front raise']],
      ['legs', ['Đẩy hông']],
      ['core', ['Plank']],
      ['full-body', ['Clean']],
      ['other', ['Bài tự tạo']]
    ]);
  });

  it('combines group filtering with accent-insensitive search across exercise and muscle labels', () => {
    const groups = groupExercisesByMuscle(SEED_EXERCISES);
    const matching = (
      query: string,
      group: Parameters<typeof filterExerciseGroups>[2] = null
    ) =>
      filterExerciseGroups(groups, query, group).flatMap((section) =>
        section.exercises.map((exercise) => exercise.id)
      );

    expect(matching('xo')).toEqual(['ex-lat-pulldown']);
    expect(matching('LƯNG')).toEqual(['ex-lat-pulldown', 'ex-cable-row']);
    expect(matching('day doc nguc', 'chest')).toEqual(['ex-incline-smith']);
    expect(matching('nguc', 'back')).toEqual([]);
    expect(matching('', 'arms')).toEqual(['ex-cable-curl', 'ex-tri-ext']);
    expect(matching('')).toHaveLength(SEED_EXERCISES.length);
  });

  it('shows English names for built-in exercises and searches them in either language (KH9)', () => {
    const bench = SEED_EXERCISES.find(
      (exercise) => exercise.id === 'ex-bench'
    )!;
    const oldName = 'Đẩy Ngực Ngang Tạ Đòn';
    expect(bench).toMatchObject({
      name: 'Barbell Bench Press',
      primary_muscle: 'Ngực Giữa'
    });
    expect(searchExercises(SEED_EXERCISES, 'bench press barbell')).toEqual([
      bench
    ]);
    expect(searchExercises(SEED_EXERCISES, 'day nguc ngang')).toEqual([bench]);
    const cloudId = '00000000-0000-4000-8000-000000000001';
    const cloudBench = {
      ...bench,
      id: cloudId,
      name: getEnglishExerciseName(cloudId, oldName)
    };
    expect(cloudBench.name).toBe(bench.name);
    expect(searchExercises([cloudBench], oldName)).toEqual([cloudBench]);
    expect(getEnglishExerciseName('ex-custom-my-bench', oldName)).toBe(oldName);
  });

  it('groups the expanded catalog and finds imported exercises by name and equipment (KH10)', () => {
    const groups = groupExercisesByMuscle(EXERCISE_CATALOG);
    expect(groups.flatMap((group) => group.exercises)).toHaveLength(
      EXERCISE_CATALOG.length
    );
    expect(EXERCISE_CATALOG.length).toBeGreaterThan(600);
    expect(new Set(EXERCISE_CATALOG.map((exercise) => exercise.id)).size).toBe(
      EXERCISE_CATALOG.length
    );
    expect(
      EXERCISE_CATALOG.filter((exercise) => exercise.name === 'Leg Press').map(
        (exercise) => exercise.id
      )
    ).toEqual(['ex-leg-press']);
    expect(
      filterExerciseGroups(
        groups,
        'incline dumbbell press ta don',
        'chest'
      ).flatMap((group) => group.exercises)
    ).toContainEqual(
      expect.objectContaining({
        id: 'ex-freedb-Incline_Dumbbell_Press',
        primary_muscle: 'Ngực',
        equipment: 'Tạ đơn'
      })
    );
    expect(
      filterExerciseGroups(groups, 'incline dumbbell press', 'legs')
    ).toEqual([]);
  });
});
