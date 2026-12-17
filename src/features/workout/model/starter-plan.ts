import { isValidWorkoutPlan } from './workout-validation';
import type {
  Exercise,
  GoalType,
  WorkoutDayFields,
  WorkoutExercise
} from '../../tracker/model/types';

export const STARTER_FREQUENCIES = [2, 3, 4, 5] as const;
export const STARTER_EQUIPMENT = {
  gym: 'Máy và tạ ở phòng gym',
  dumbbells: 'Tạ đơn',
  bodyweight: 'Không có dụng cụ'
} as const;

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

type Movement =
  | 'squat'
  | 'hinge'
  | 'push'
  | 'pull'
  | 'press'
  | 'lunge'
  | 'calf'
  | 'core'
  | 'leg'
  | 'bridge'
  | 'triceps'
  | 'glutes';
type Equipment = StarterPlanPreferences['equipment'];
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

const core = [
  'ex-freedb-Reverse_Crunch',
  'ex-freedb-Crunches',
  'ex-freedb-Cross-Body_Crunch'
];
const lunge = 'ex-freedb-Bodyweight_Walking_Lunge';

// An equipment label alone cannot rule out pull-up bars, benches or other supports.
const exercisesByEquipment: Record<
  Equipment,
  Partial<Record<Movement, string[]>>
> = {
  gym: {
    squat: ['ex-leg-press', 'ex-squat'],
    hinge: ['ex-rdl', 'ex-freedb-Stiff-Legged_Barbell_Deadlift'],
    push: ['ex-bench', 'ex-incline-smith'],
    pull: [
      'ex-cable-row',
      'ex-lat-pulldown',
      'ex-freedb-Bent_Over_Barbell_Row'
    ],
    press: ['ex-ohp', 'ex-freedb-Dumbbell_Shoulder_Press'],
    lunge: ['ex-freedb-Dumbbell_Lunges', 'ex-freedb-Dumbbell_Rear_Lunge'],
    calf: ['ex-calf-raise', 'ex-freedb-Standing_Dumbbell_Calf_Raise'],
    core
  },
  dumbbells: {
    squat: ['ex-freedb-Dumbbell_Squat', 'ex-freedb-Plie_Dumbbell_Squat'],
    hinge: ['ex-freedb-Stiff-Legged_Dumbbell_Deadlift'],
    push: ['ex-freedb-Dumbbell_Floor_Press', 'ex-freedb-Pushups'],
    pull: [
      'ex-freedb-Bent_Over_Two-Dumbbell_Row',
      'ex-freedb-Bent_Over_Two-Dumbbell_Row_With_Palms_In'
    ],
    press: [
      'ex-freedb-Standing_Dumbbell_Press',
      'ex-freedb-Standing_Palms-In_Dumbbell_Press'
    ],
    lunge: ['ex-freedb-Dumbbell_Rear_Lunge', 'ex-freedb-Dumbbell_Lunges'],
    calf: ['ex-freedb-Standing_Dumbbell_Calf_Raise'],
    core
  },
  bodyweight: {
    leg: ['ex-freedb-Bodyweight_Squat', lunge],
    bridge: ['ex-freedb-Butt_Lift_Bridge', 'ex-freedb-Single_Leg_Glute_Bridge'],
    push: [
      'ex-freedb-Pushups',
      'ex-freedb-Push-Up_Wide',
      'ex-freedb-Pushups_Close_and_Wide_Hand_Positions'
    ],
    triceps: [
      'ex-freedb-Body-Up',
      'ex-freedb-Push-Ups_-_Close_Triceps_Position'
    ],
    glutes: ['ex-freedb-Glute_Kickback', 'ex-freedb-Leg_Lift'],
    core
  }
};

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

type SessionTemplate = {
  name: string;
  focus: string;
  movements: Movement[];
  floor: Movement[];
  variant: number;
};
const fullA: SessionTemplate = {
  name: 'Toàn thân A',
  focus: 'Chân, ngực, lưng, thân giữa',
  movements: ['squat', 'push', 'pull', 'hinge', 'core'],
  floor: ['leg', 'push', 'bridge', 'core'],
  variant: 0
};
const fullB: SessionTemplate = {
  name: 'Toàn thân B',
  focus: 'Chân, vai, lưng, thân giữa',
  movements: ['lunge', 'press', 'pull', 'hinge', 'core'],
  floor: ['bridge', 'push', 'leg', 'core'],
  variant: 1
};
const fullC: SessionTemplate = {
  name: 'Toàn thân C',
  focus: 'Chân, ngực, lưng, vai',
  movements: ['hinge', 'push', 'pull', 'press', 'core'],
  floor: ['push', 'leg', 'glutes', 'core'],
  variant: 2
};
const upperA: SessionTemplate = {
  name: 'Thân trên A',
  focus: 'Ngực, lưng, vai',
  movements: ['push', 'pull', 'press', 'core'],
  floor: ['push', 'triceps', 'core'],
  variant: 0
};
const upperB: SessionTemplate = {
  name: 'Thân trên B',
  focus: 'Vai, lưng, ngực',
  movements: ['press', 'pull', 'push', 'core'],
  floor: ['triceps', 'push', 'core'],
  variant: 1
};
const lowerA: SessionTemplate = {
  name: 'Thân dưới A',
  focus: 'Đùi, mông, bắp chân',
  movements: ['squat', 'hinge', 'lunge', 'calf', 'core'],
  floor: ['leg', 'bridge', 'glutes', 'core'],
  variant: 0
};
const lowerB: SessionTemplate = {
  name: 'Thân dưới B',
  focus: 'Mông, đùi sau, thân giữa',
  movements: ['hinge', 'lunge', 'squat', 'core'],
  floor: ['bridge', 'leg', 'glutes', 'core'],
  variant: 1
};
const schedules = {
  2: [fullA, fullB],
  3: [fullA, fullB, fullC],
  4: [upperA, lowerA, upperB, lowerB],
  5: [upperA, lowerA, upperB, lowerB, fullC]
};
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
