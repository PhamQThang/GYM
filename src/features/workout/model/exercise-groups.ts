import type { Exercise } from '../../tracker/model/types';
import { getExerciseSearchAlias } from './exercise-names';

const MUSCLE_GROUPS = [
  { id: 'chest', label: 'Ngực', pattern: /\b(nguc|chest|pecs?|pectorals?)\b/ },
  {
    id: 'back',
    label: 'Lưng',
    pattern: /\b(lung|xo|cau vai|back|lats?|traps?|trapezius|rhomboids?)\b/
  },
  {
    id: 'shoulders',
    label: 'Vai',
    pattern: /\b(vai|shoulders?|delts?|deltoids?)\b/
  },
  {
    id: 'arms',
    label: 'Tay',
    pattern: /\b(tay|arms?|biceps?|triceps?|forearms?)\b/
  },
  {
    id: 'legs',
    label: 'Chân & Mông',
    pattern:
      /\b(chan|dui|mong|hong|legs?|hips?|quads?|quadriceps|hamstrings?|glutes?|gluteus|calves|calf|adductors?|abductors?)\b/
  },
  {
    id: 'core',
    label: 'Bụng & Core',
    pattern: /\b(bung|eo|core|abs|abdominals?|obliques?)\b/
  },
  {
    id: 'full-body',
    label: 'Toàn thân',
    pattern: /\b(toan than|full body|whole body|total body)\b/
  },
  { id: 'other', label: 'Khác', pattern: null }
] as const;

export type MuscleGroupId = (typeof MUSCLE_GROUPS)[number]['id'];
type GroupableExercise = Pick<
  Exercise,
  'name' | 'primary_muscle' | 'equipment' | 'is_active'
> & { id?: string };
type ExerciseGroup<T> = { id: MuscleGroupId; label: string; exercises: T[] };

function normalizeText(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function groupExercisesByMuscle<T extends GroupableExercise>(
  exercises: readonly T[]
): ExerciseGroup<T>[] {
  const groups = new Map<MuscleGroupId, T[]>();
  for (const exercise of exercises) {
    if (exercise.is_active === false) continue;
    const muscle = normalizeText(exercise.primary_muscle);
    const id =
      MUSCLE_GROUPS.find((group) => group.pattern?.test(muscle))?.id ?? 'other';
    const groupExercises = groups.get(id);
    if (groupExercises) groupExercises.push(exercise);
    else groups.set(id, [exercise]);
  }

  return MUSCLE_GROUPS.flatMap(({ id, label }) => {
    const exercises = groups.get(id);
    return exercises ? [{ id, label, exercises }] : [];
  });
}

export function filterExerciseGroups<T extends GroupableExercise>(
  groups: ExerciseGroup<T>[],
  search: string,
  selectedGroup: MuscleGroupId | null
): ExerciseGroup<T>[] {
  return groups.flatMap((group) => {
    if (selectedGroup !== null && group.id !== selectedGroup) return [];
    const exercises = searchExercises(group.exercises, search, group.label);
    return exercises.length ? [{ ...group, exercises }] : [];
  });
}

export function searchExercises<T extends GroupableExercise>(
  exercises: T[],
  search: string,
  groupLabel = ''
) {
  const tokens = normalizeText(search).split(' ').filter(Boolean);
  if (!tokens.length) return exercises;
  return exercises.filter((exercise) => {
    const alias = exercise.id
      ? getExerciseSearchAlias(exercise.id, exercise.name)
      : '';
    const searchable = normalizeText(
      `${exercise.name} ${alias} ${exercise.primary_muscle} ${exercise.equipment ?? ''} ${groupLabel}`
    );
    return tokens.every((token) => searchable.includes(token));
  });
}
