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
  'squat' | 'hinge' | 'push' | 'pull' | 'press' | 'lunge' | 'calf' | 'core';
type SessionTemplate = { name: string; focus: string; movements: Movement[] };
type Prescription = Pick<
  WorkoutExercise,
  'planned_sets' | 'rep_range_min' | 'rep_range_max' | 'rest_seconds'
>;

const exercisesByEquipment: Record<
  StarterPlanPreferences['equipment'],
  Partial<Record<Movement, string[]>>
> = {
  gym: {
    squat: ['ex-leg-press', 'ex-squat'],
    hinge: ['ex-rdl', 'ex-leg-curl'],
    push: ['ex-bench', 'ex-incline-smith'],
    pull: ['ex-cable-row', 'ex-lat-pulldown'],
    press: ['ex-ohp', 'ex-freedb-Dumbbell_Shoulder_Press'],
    lunge: ['ex-freedb-Dumbbell_Lunges', 'ex-leg-press'],
    calf: ['ex-calf-raise', 'ex-freedb-Standing_Dumbbell_Calf_Raise'],
    core: ['ex-freedb-Reverse_Crunch', 'ex-freedb-Crunches']
  },
  dumbbells: {
    squat: ['ex-freedb-Dumbbell_Squat', 'ex-freedb-Plie_Dumbbell_Squat'],
    hinge: [
      'ex-freedb-Stiff-Legged_Dumbbell_Deadlift',
      'ex-freedb-Butt_Lift_Bridge'
    ],
    push: ['ex-freedb-Dumbbell_Floor_Press', 'ex-freedb-Pushups'],
    pull: [
      'ex-freedb-Bent_Over_Two-Dumbbell_Row',
      'ex-freedb-Bent_Over_Two-Dumbbell_Row_With_Palms_In'
    ],
    press: ['ex-freedb-Standing_Dumbbell_Press', 'ex-freedb-Dumbbell_Raise'],
    lunge: ['ex-freedb-Dumbbell_Rear_Lunge', 'ex-freedb-Dumbbell_Lunges'],
    calf: ['ex-freedb-Standing_Dumbbell_Calf_Raise'],
    core: ['ex-freedb-Reverse_Crunch', 'ex-freedb-Crunches']
  },
  bodyweight: {
    squat: ['ex-freedb-Bodyweight_Squat'],
    hinge: ['ex-freedb-Butt_Lift_Bridge', 'ex-freedb-Single_Leg_Glute_Bridge'],
    push: [
      'ex-freedb-Pushups',
      'ex-freedb-Pushups_Close_and_Wide_Hand_Positions'
    ],
    press: ['ex-freedb-Push_Up_to_Side_Plank', 'ex-freedb-Pushups'],
    lunge: ['ex-freedb-Bodyweight_Walking_Lunge'],
    core: ['ex-freedb-Reverse_Crunch', 'ex-freedb-Cross-Body_Crunch']
  }
};

const fullA: SessionTemplate = {
  name: 'Toàn thân A',
  focus: 'Chân, ngực, lưng, thân giữa',
  movements: ['squat', 'push', 'pull', 'hinge', 'core']
};
const fullB: SessionTemplate = {
  name: 'Toàn thân B',
  focus: 'Chân, vai, lưng, thân giữa',
  movements: ['lunge', 'press', 'pull', 'hinge', 'core']
};
const fullC: SessionTemplate = {
  name: 'Toàn thân C',
  focus: 'Chân, vai, ngực, thân giữa',
  movements: ['hinge', 'push', 'pull', 'press', 'core']
};
const upperA: SessionTemplate = {
  name: 'Thân trên A',
  focus: 'Ngực, lưng, vai',
  movements: ['push', 'pull', 'press', 'core']
};
const upperB: SessionTemplate = {
  name: 'Thân trên B',
  focus: 'Vai, lưng, ngực',
  movements: ['press', 'pull', 'push', 'core']
};
const lowerA: SessionTemplate = {
  name: 'Thân dưới A',
  focus: 'Đùi, mông, bắp chân',
  movements: ['squat', 'hinge', 'lunge', 'calf', 'core']
};
const lowerB: SessionTemplate = {
  name: 'Thân dưới B',
  focus: 'Mông, đùi sau, thân giữa',
  movements: ['hinge', 'lunge', 'squat', 'core']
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

export type StarterPlan = {
  name: string;
  phase: string;
  days: (WorkoutDayFields & { exercises: Exercise[] })[];
  prescription: Prescription;
};

export function suggestStarterPlan(
  preferences: StarterPlanPreferences,
  catalog: Exercise[]
): StarterPlan | null {
  const goal = goals[preferences.goal];
  const candidates = exercisesByEquipment[preferences.equipment];
  const available = new Map(
    catalog
      .filter((exercise) => exercise.is_active !== false)
      .map((exercise) => [exercise.id, exercise])
  );
  const days = schedules[preferences.frequency].map((session, index) => {
    const exercises: Exercise[] = [];
    for (const movement of session.movements) {
      const exercise = candidates[movement]
        ?.map((id) => available.get(id))
        .find((option) => option && !exercises.includes(option));
      if (exercise) exercises.push(exercise);
    }
    return {
      name: session.name,
      day_of_week: weekdays[preferences.frequency][index] ?? 1,
      focus:
        preferences.equipment === 'bodyweight'
          ? 'Tập với trọng lượng cơ thể'
          : session.focus,
      notes: '',
      exercises
    };
  });
  if (days.some((day) => day.exercises.length < 2)) return null;

  return {
    name: `${goal.label} · ${preferences.frequency} buổi`,
    phase: goal.label,
    days,
    prescription: {
      planned_sets: goal.sets,
      rep_range_min: goal.minReps,
      rep_range_max: goal.maxReps,
      rest_seconds: 90
    }
  };
}
