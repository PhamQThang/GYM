import { describe, expect, it } from 'vitest';
import { EXERCISE_CATALOG as catalog } from '@/src/features/tracker/model/seed';
import {
  suggestStarterPlan,
  STARTER_FREQUENCIES,
  STARTER_EQUIPMENT
} from '@/src/features/workout/model/starter-plan';
import {
  makeSwapRequest,
  previewSwap
} from '@/src/features/workout/model/starter-swap';
import {
  isSwapRequest,
  readSwapResult
} from '../../../supabase/functions/_shared/workout-swap';

const plan = suggestStarterPlan(
  { equipment: 'gym', frequency: 3, goal: 'Lean Bulk' },
  catalog
)!;
const original = 'ex-cable-row';
const target = 'ex-freedb-Bent_Over_Barbell_Row';
const request = {
  version: 1,
  day: 0,
  slot: 2,
  frequency: 3,
  equipment: 'gym',
  current: original,
  alternatives: [target],
  preference: 'freeWeights'
} as const;
const patch = {
  op: 'replaceExercise',
  day: 0,
  slot: 2,
  from: original,
  to: target
};
const result = { version: 1, change: patch };

describe('one exercise swap', () => {
  it('sends only the chosen slot and public catalog IDs', () => {
    expect(makeSwapRequest(plan, catalog, 0, 2, 'freeWeights')).toEqual(
      request
    );
    expect(isSwapRequest(request)).toBe(true);
    expect(makeSwapRequest(plan, catalog, 0, 22, 'simple')).toBeNull();
  });
  it('only offers preferences that can be satisfied by the remaining exercises', () => {
    expect(makeSwapRequest(plan, catalog, 0, 2, 'minimal')).toBeNull();
    expect(makeSwapRequest(plan, catalog, 0, 4, 'freeWeights')).toBeNull();
    expect(
      isSwapRequest({ ...request, alternatives: ['ex-lat-pulldown', target] })
    ).toBe(false);
    const floor = suggestStarterPlan(
      { equipment: 'bodyweight', frequency: 3, goal: 'Cut' },
      catalog
    )!;
    for (const preference of ['minimal', 'freeWeights'] as const) {
      expect(makeSwapRequest(floor, catalog, 0, 1, preference)).toBeNull();
    }
    const db = suggestStarterPlan(
      { equipment: 'dumbbells', frequency: 3, goal: 'Cut' },
      catalog
    )!;
    expect(makeSwapRequest(db, catalog, 0, 1, 'minimal')?.alternatives).toEqual(
      ['ex-freedb-Pushups']
    );
    expect(makeSwapRequest(db, catalog, 0, 1, 'freeWeights')).toBeNull();
  });
  it('uses the same reviewed equipment and movements in every template', () => {
    for (const equipment of Object.keys(
      STARTER_EQUIPMENT
    ) as (keyof typeof STARTER_EQUIPMENT)[]) {
      for (const frequency of STARTER_FREQUENCIES) {
        const draft = suggestStarterPlan(
          { equipment, frequency, goal: 'Cut' },
          catalog
        )!;
        draft.days.forEach((day, i) =>
          day.exercises.forEach((slot, j) => {
            const req = makeSwapRequest(draft, catalog, i, j, 'simple');
            if (!req) {
              expect(equipment).toBe('dumbbells');
              expect(['hinge', 'calf']).toContain(slot.movement);
              return;
            }
            expect(isSwapRequest(req)).toBe(true);
            expect(req.alternatives).not.toContain(slot.exercise_id);
            for (const id of req.alternatives)
              expect(catalog.some((e) => e.id === id)).toBe(true);
          })
        );
      }
    }
  });
  it.each([
    { day: 3 },
    { slot: 0 },
    { slot: -1 },
    { day: 0.3 },
    { frequency: 9 },
    { frequency: 4 },
    { equipment: 'dumbbells' },
    { current: 'made-up' },
    { alternatives: [original] },
    { alternatives: ['ex-bench'] },
    { alternatives: [] },
    { alternatives: [target, target] },
    { alternatives: [target, 'made-up'] },
    { preference: 'message including private information' },
    { preference: '__proto__' },
    { userId: 'spoof' },
    { version: 2 }
  ])('rejects forged requests %j', (override) => {
    expect(isSwapRequest({ ...request, ...override })).toBe(false);
  });
  it('preserves sets and targets and leaves the original draft untouched', () => {
    const req = makeSwapRequest(plan, catalog, 0, 2, 'freeWeights')!;
    const next = previewSwap(plan, catalog, req, result)!;
    const expected = structuredClone(plan);
    expected.days[0]!.exercises[2]!.exercise_id = target;
    expect(next).toEqual(expected);
    expect(plan.days[0]!.exercises[2]!.exercise_id).toBe(original);
    expect(readSwapResult({ version: 1, change: null }, req)).toBeNull();
    expect(
      previewSwap(plan, catalog, req, { version: 1, change: null })
    ).toBeNull();
  });
  it('blocks stale results, hidden or duplicate exercises, and malformed patches', () => {
    const req = makeSwapRequest(plan, catalog, 0, 2, 'freeWeights')!;
    const stale = structuredClone(plan);
    stale.days[0]!.exercises[2]!.exercise_id = 'ex-lat-pulldown';
    const hidden = catalog.map((e) =>
      e.id === target ? { ...e, is_active: false } : e
    );
    expect(previewSwap(stale, catalog, req, result)).toBeNull();
    expect(previewSwap(plan, hidden, req, result)).toBeNull();
    const duplicate = structuredClone(plan);
    duplicate.days[0]!.exercises[1]!.exercise_id = target;
    expect(previewSwap(duplicate, catalog, req, result)).toBeNull();
    for (const invalid of [
      null,
      { ...result, extra: 1 },
      { changes: [patch, patch] },
      ...[
        { from: target },
        { to: original },
        { to: 'ex-squat' },
        { to: 'made-up' },
        { op: 'delete' },
        { slot: 3 },
        { day: 1 },
        { sets: 5 }
      ].map((diff) => ({ version: 1, change: { ...patch, ...diff } }))
    ]) {
      expect(readSwapResult(invalid, req)).toBeUndefined();
      expect(previewSwap(plan, catalog, req, invalid)).toBeNull();
    }
  });
});
