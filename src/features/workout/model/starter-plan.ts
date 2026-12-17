import {
  STARTER_EQUIPMENT,
  STARTER_FREQUENCIES,
  exercisesByEquipment,
  schedules,
  lunge,
  type Equipment,
  type Movement
} from '../../../../supabase/functions/_shared/starter-catalog';
export { STARTER_EQUIPMENT, STARTER_FREQUENCIES };
import { isValidWorkoutPlan } from './workout-validation';
import type {
  Exercise,
  GoalType,
  WorkoutDayFields,
  WorkoutExercise
} from '../../tracker/model/types';

const goals = {
  'Lean Bulk': { label: 'Tăng cơ', sets: 3, minReps: 8, maxReps: 12 },
  Cut: { label: 'Giảm mỡ', sets: 2, minReps: 10, maxReps: 15 },
  Maintenance: { label: 'Duy trì thể lực', sets: 2, minReps: 8, maxReps: 12 }
} satisfies Record<
  GoalType,
  { label: string; sets: number; minReps: number; maxReps: number }
>;

export const STARTER_GOALS = (Object.keys(goals) as GoalType[]).map(
  (value) => ({ value, label: goals[value].label })
);

export type StarterPlanPreferences = {
  frequency: (typeof STARTER_FREQUENCIES)[number];
  goal: GoalType;
  equipment: keyof typeof STARTER_EQUIPMENT;
};

type Prescription = Pick<
  WorkoutExercise,
  'planned_sets' | 'rep_range_min' | 'rep_range_max' | 'rest_seconds'
>;
export type StarterSlot = Prescription & {
  movement: Movement;
  exercise_id: string;
};
export type StarterPlan = {
  preferences: StarterPlanPreferences;
  name: string;
  phase: string;
  days: (WorkoutDayFields & { exercises: StarterSlot[] })[];
};

export const MAX_STARTER_SETS = 20;
export const MAX_STARTER_REPS = 100;

export function getStarterChoices(
  equipment: Equipment,
  movement: Movement,
  catalog: Exercise[],
  exclude: string[] = []
): Exercise[] {
  const ids = exercisesByEquipment[equipment][movement] ?? [];
  return ids.flatMap((id) => {
    if (exclude.includes(id)) return [];
    const exercise = catalog.find((item) => item.id === id);
    if (!exercise || exercise.is_active === false) return [];
    if (
      equipment === 'gym' ||
      exercise.equipment === 'Trọng lượng cơ thể' ||
      (equipment === 'dumbbells' && exercise.equipment === 'Tạ đơn') ||
      (id === lunge && !exercise.equipment)
    )
      return [exercise];
    return [];
  });
}

const weekdays = {
  2: [1, 4],
  3: [1, 3, 5],
  4: [1, 2, 4, 6],
  5: [1, 2, 3, 5, 6]
};

function prescription(
  goal: GoalType,
  movement: Movement,
  index: number
): Prescription {
  if (movement === 'core') {
    return {
      planned_sets: 2,
      rep_range_min: 12,
      rep_range_max: 15,
      rest_seconds: 45
    };
  }
  const { sets, minReps, maxReps } = goals[goal];
  const accessory =
    index >= 3 || movement === 'triceps' || movement === 'glutes';
  return {
    planned_sets: accessory ? 2 : sets,
    rep_range_min: accessory ? 10 : minReps,
    rep_range_max: accessory ? 15 : maxReps,
    rest_seconds: accessory ? 60 : 90
  };
}

export function suggestStarterPlan(
  preferences: StarterPlanPreferences,
  catalog: Exercise[]
): StarterPlan | null {
  const { goal, frequency, equipment } = preferences;
  const label = goals[goal].label;
  const days: StarterPlan['days'] = [];
  for (const [index, session] of schedules[frequency].entries()) {
    const exercises: StarterSlot[] = [];
    const floor = equipment === 'bodyweight';
    const movements = floor ? session.floor : session.movements;
    for (const [position, movement] of movements.entries()) {
      const choices = getStarterChoices(
        equipment,
        movement,
        catalog,
        exercises.map((slot) => slot.exercise_id)
      );
      if (!choices.length) return null;
      const exercise = choices[session.variant % choices.length]!;
      exercises.push({
        exercise_id: exercise.id,
        movement,
        ...prescription(goal, movement, position)
      });
    }
    days.push({
      name: session.name,
      day_of_week: weekdays[frequency][index] ?? 1,
      focus: floor ? 'Tập với trọng lượng cơ thể' : session.focus,
      notes: '',
      exercises
    });
  }
  return {
    preferences,
    name: `${label} · ${frequency} buổi`,
    phase: label,
    days
  };
}

export function getStarterPlanIssue(plan: StarterPlan, catalog: Exercise[]) {
  const { frequency, equipment } = plan.preferences;
  const sessions = schedules[frequency];
  const incomplete = 'Thông tin giáo án chưa hợp lệ. Hãy tạo lại gợi ý.';
  if (!plan.name.trim() || plan.days.length !== sessions.length)
    return { dayIndex: 0, slotIndex: 0, message: incomplete };
  for (const [dayIndex, day] of plan.days.entries()) {
    const session = sessions[dayIndex]!;
    const movements =
      equipment === 'bodyweight' ? session.floor : session.movements;
    if (
      !day.name.trim() ||
      !Number.isInteger(day.day_of_week) ||
      day.day_of_week < 0 ||
      day.day_of_week > 6 ||
      day.exercises.length !== movements.length
    )
      return { dayIndex, slotIndex: 0, message: incomplete };
    const used: string[] = [];
    for (const [slotIndex, slot] of day.exercises.entries()) {
      if (
        slot.movement !== movements[slotIndex] ||
        !getStarterChoices(equipment, slot.movement, catalog, used).some(
          (item) => item.id === slot.exercise_id
        )
      ) {
        return {
          dayIndex,
          slotIndex,
          message: 'Bài này không còn phù hợp. Hãy đổi bài hoặc tạo lại gợi ý.'
        };
      }
      used.push(slot.exercise_id);
      if (
        !isValidWorkoutPlan(slot) ||
        slot.planned_sets > MAX_STARTER_SETS ||
        slot.rep_range_min < 1 ||
        slot.rep_range_max > MAX_STARTER_REPS
      ) {
        return {
          dayIndex,
          slotIndex,
          message: `Nhập số nguyên từ 1 đến ${MAX_STARTER_SETS} hiệp và 1 đến ${MAX_STARTER_REPS} lần. Số lần tối thiểu không được vượt tối đa.`
        };
      }
    }
  }
}
