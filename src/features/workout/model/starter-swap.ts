import {
  isSwapRequest,
  matchesPreference,
  readSwapResult,
  type SwapPreference,
  type SwapRequest
} from '../../../../supabase/functions/_shared/workout-swap';
import type { Exercise } from '../../tracker/model/types';
import {
  getStarterChoices,
  getStarterPlanIssue,
  type StarterPlan
} from './starter-plan';

export function makeSwapRequest(
  plan: StarterPlan,
  catalog: Exercise[],
  day: number,
  slot: number,
  preference: SwapPreference
): SwapRequest | null {
  const slots = plan.days[day]?.exercises;
  const selected = slots?.[slot];
  if (!slots || !selected || getStarterPlanIssue(plan, catalog)) return null;
  const { equipment, frequency } = plan.preferences;
  const alternatives = getStarterChoices(
    equipment,
    selected.movement,
    catalog,
    slots.map((row) => row.exercise_id)
  )
    .map((item) => item.id)
    .filter((id) => matchesPreference(selected.exercise_id, id, preference));
  const request = {
    version: 1,
    day,
    slot,
    frequency,
    equipment,
    current: selected.exercise_id,
    alternatives,
    preference
  };
  return isSwapRequest(request) ? request : null;
}

export function previewSwap(
  plan: StarterPlan,
  catalog: Exercise[],
  request: SwapRequest,
  response: unknown
): StarterPlan | null {
  const change = readSwapResult(response, request);
  if (
    !change ||
    !isSwapRequest(request) ||
    plan.preferences.equipment !== request.equipment ||
    plan.preferences.frequency !== request.frequency ||
    plan.days[change.day]?.exercises[change.slot]?.exercise_id !== change.from
  )
    return null;
  const updated = structuredClone(plan);
  updated.days[change.day]!.exercises[change.slot]!.exercise_id = change.to;
  return getStarterPlanIssue(updated, catalog) ? null : updated;
}
