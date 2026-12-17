// Public template metadata shared by the browser and the Edge Function.
export const STARTER_FREQUENCIES = [2, 3, 4, 5] as const;
export const STARTER_EQUIPMENT = {
  gym: 'Máy và tạ ở phòng gym',
  dumbbells: 'Tạ đơn',
  bodyweight: 'Không có dụng cụ'
} as const;

export type Movement =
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
export type Equipment = keyof typeof STARTER_EQUIPMENT;
const core = [
  'ex-freedb-Reverse_Crunch',
  'ex-freedb-Crunches',
  'ex-freedb-Cross-Body_Crunch'
];
export const lunge = 'ex-freedb-Bodyweight_Walking_Lunge';

// An equipment label alone cannot rule out pull-up bars, benches or other supports.
export const exercisesByEquipment: Record<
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
export const schedules = {
  2: [fullA, fullB],
  3: [fullA, fullB, fullC],
  4: [upperA, lowerA, upperB, lowerB],
  5: [upperA, lowerA, upperB, lowerB, fullC]
};
