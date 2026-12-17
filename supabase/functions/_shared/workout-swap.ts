import {
  STARTER_EQUIPMENT,
  STARTER_FREQUENCIES,
  exercisesByEquipment,
  schedules,
  type Equipment
} from './starter-catalog.ts';

export const swapPreferences = {
  simple: 'Dễ thực hiện hơn',
  minimal: 'Không cần dụng cụ',
  freeWeights: 'Ưu tiên tạ tự do',
  variety: 'Đổi biến thể cùng động tác'
} as const;
export type SwapPreference = keyof typeof swapPreferences;
export type SwapRequest = {
  version: 1;
  frequency: (typeof STARTER_FREQUENCIES)[number];
  equipment: Equipment;
  day: number;
  slot: number;
  current: string;
  alternatives: string[];
  preference: SwapPreference;
};
type SwapChange = {
  op: 'replaceExercise';
  day: number;
  slot: number;
  from: string;
  to: string;
};
export type SwapResult = { version: 1; change: SwapChange | null };

function exact(
  value: unknown,
  keys: string[]
): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}
function index(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

const noEquipment = new Set(
  Object.values(exercisesByEquipment.bodyweight).flat()
);
const freeWeights = new Set([
  ...Object.values(exercisesByEquipment.dumbbells)
    .flat()
    .filter((id) => !noEquipment.has(id)),
  'ex-squat',
  'ex-rdl',
  'ex-bench',
  'ex-ohp',
  'ex-freedb-Stiff-Legged_Barbell_Deadlift',
  'ex-freedb-Bent_Over_Barbell_Row',
  'ex-freedb-Dumbbell_Shoulder_Press'
]);

export function matchesPreference(
  current: string,
  candidate: string,
  preference: SwapPreference
) {
  if (preference === 'minimal')
    return !noEquipment.has(current) && noEquipment.has(candidate);
  if (preference === 'freeWeights') return freeWeights.has(candidate);
  return true;
}

// The browser may narrow choices (hidden exercises), never expand them.
export function isSwapRequest(value: unknown): value is SwapRequest {
  if (
    !exact(value, [
      'version',
      'frequency',
      'equipment',
      'day',
      'slot',
      'current',
      'alternatives',
      'preference'
    ]) ||
    value.version !== 1 ||
    !STARTER_FREQUENCIES.some((n) => n === value.frequency) ||
    typeof value.equipment !== 'string' ||
    !Object.hasOwn(STARTER_EQUIPMENT, value.equipment) ||
    typeof value.preference !== 'string' ||
    !Object.hasOwn(swapPreferences, value.preference) ||
    !index(value.day) ||
    !index(value.slot) ||
    typeof value.current !== 'string' ||
    !Array.isArray(value.alternatives)
  )
    return false;
  const session =
    schedules[value.frequency as SwapRequest['frequency']][value.day];
  if (!session) return false;
  const equipment = value.equipment as Equipment;
  const movement = (
    equipment === 'bodyweight' ? session.floor : session.movements
  )[value.slot];
  if (!movement) return false;
  const ids = exercisesByEquipment[equipment][movement];
  const { alternatives: choices, current, preference } = value;
  return (
    !!ids &&
    ids.includes(value.current) &&
    choices.length > 0 &&
    choices.length < ids.length &&
    new Set(choices).size === choices.length &&
    choices.every(
      (id) =>
        typeof id === 'string' &&
        id !== current &&
        ids.includes(id) &&
        matchesPreference(current, id, preference as SwapPreference)
    )
  );
}

// null is an explicit "no match", undefined is invalid.
export function readSwapResult(
  value: unknown,
  req: SwapRequest
): SwapChange | null | undefined {
  if (!exact(value, ['version', 'change']) || value.version !== 1) return;
  const change = value.change;
  if (change === null) return null;
  if (
    exact(change, ['op', 'day', 'slot', 'from', 'to']) &&
    change.op === 'replaceExercise' &&
    change.day === req.day &&
    change.slot === req.slot &&
    change.from === req.current &&
    typeof change.to === 'string' &&
    change.to !== req.current &&
    req.alternatives.includes(change.to)
  ) {
    return {
      op: 'replaceExercise',
      day: req.day,
      slot: req.slot,
      from: req.current,
      to: change.to
    };
  }
}
