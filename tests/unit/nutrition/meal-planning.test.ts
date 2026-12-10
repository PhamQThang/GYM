import { describe, expect, it } from 'vitest';
import {
  applyMealAction,
  buildDailyPlan,
  emptyNutritionPlan,
  freePortionUnits,
  getPendingPlannedMeals,
  macroKeys,
  mealGrams,
  summarizeNutritionDay,
  type NutritionData
} from '@/src/features/nutrition/model/meal-planning';
import { createPersonalMealPrep } from '@/src/features/nutrition/model/meal-prep';
import { createEmptyPersonalTracker } from '@/src/features/tracker/api/personal-tracker';
import {
  createBackupPayload,
  validateImportPayload
} from '@/src/features/tracker/model/data-management';

const date = '2026-12-09';
const tomorrow = '2026-12-10';
const timestamp = '2026-12-09T05:00:00.000Z';
const base = (): NutritionData => ({
  mealTemplates: [],
  meals: [],
  mealItems: [],
  nutritionPlan: { ...emptyNutritionPlan(), setup: createPersonalMealPrep([]) }
});
const day = () => buildDailyPlan(base(), 'owner', date);

describe('personal meal prep', () => {
  it('uses the supplied three meals with the photographed portions', () => {
    const { meals, nutritionPlan } = day();
    expect(meals.map((meal) => meal.name)).toEqual([
      'Bữa sáng',
      'Bữa trưa',
      'Bữa tối'
    ]);
    expect(nutritionPlan.portions.map((p) => p.units / 10)).toEqual([
      200, 150, 500, 200, 150, 150, 5, 300, 150, 150, 150
    ]);
    expect(nutritionPlan.days[date]?.calories).toBe(2418);
    expect(
      buildDailyPlan(day(), 'owner', date).nutritionPlan.portions
    ).toHaveLength(11);
  });

  it('orders legacy times around noon alongside 24-hour times', () => {
    const input = base();
    const lines = input.nutritionPlan.setup!.meals[0]!.lines;
    input.nutritionPlan.setup = {
      reference: null,
      meals: [
        '01:00 Trưa',
        '08:00 Tối',
        '11:30 Trưa',
        '18:00',
        '12:30 Trưa'
      ].map((time) => ({ name: time, time, lines }))
    };
    const initial = buildDailyPlan(input, 'owner', date);
    expect(
      getPendingPlannedMeals(initial, date).map(
        ({ meal }) => meal.scheduled_time
      )
    ).toEqual(['11:30 Trưa', '12:30 Trưa', '01:00 Trưa', '18:00', '08:00 Tối']);
  });

  it('moves all of breakfast into dinner without changing same-day actual or projected totals', () => {
    const initial = day();
    const [morning, noon, evening] = initial.meals;
    if (!morning || !noon || !evening) throw new Error('Expected three meals');
    const data = applyMealAction(initial, {
      type: 'eat',
      mealId: noon.id,
      key: 'lunch',
      timestamp,
      portions: mealGrams(initial, noon.id)
    });
    expect(
      getPendingPlannedMeals(
        { ...data, meals: [...data.meals].reverse() },
        date
      ).map(({ meal }) => meal.name)
    ).toEqual(['Bữa sáng', 'Bữa tối']);

    const moved = applyMealAction(data, {
      type: 'move',
      from: morning.id,
      to: evening.id
    });
    const pending = getPendingPlannedMeals(moved, date);
    expect(pending.map(({ meal }) => meal.name)).toEqual(['Bữa tối']);
    expect(
      pending[0]!.lines
        .filter((line) => line.food.id === 'usda:168878')
        .reduce((sum, line) => sum + line.units / 10, 0)
    ).toBe(500);
    const before = summarizeNutritionDay(data, date);
    const after = summarizeNutritionDay(moved, date);
    expect(after.actual).toEqual(before.actual);
    for (const key of macroKeys)
      expect(after.projected[key]).toBeCloseTo(before.projected[key]);
  });

  it('moves only unconfirmed portions across days while keeping missing fat unknown', () => {
    const initial = day();
    const morning = initial.meals[0]!;
    const rice = mealGrams(initial, morning.id)[0]!;
    const partial = applyMealAction(initial, {
      type: 'eat',
      mealId: morning.id,
      key: 'half-rice',
      timestamp,
      portions: [{ id: rice.id, units: 1000 }]
    });
    const data = applyMealAction(partial, {
      type: 'manual',
      mealId: morning.id,
      key: 'outside',
      timestamp,
      name: 'Món ghi tay',
      macros: { calories: 150, protein: 10, carbs: 15, fat: null }
    });
    expect(
      getPendingPlannedMeals(data, date)[0]!.lines.map(
        (line) => line.units / 10
      )
    ).toEqual([100, 150]);
    expect(getPendingPlannedMeals(data, tomorrow)).toEqual([]);

    const twoDays = buildDailyPlan(data, 'owner', tomorrow);
    const tomorrowMorning = twoDays.meals.find(
      (meal) => meal.date === tomorrow
    )!;
    const moved = applyMealAction(twoDays, {
      type: 'move',
      from: morning.id,
      to: tomorrowMorning.id
    });
    expect(
      getPendingPlannedMeals(moved, date).map(({ meal }) => meal.name)
    ).toEqual(['Bữa trưa', 'Bữa tối']);
    expect(
      getPendingPlannedMeals(moved, tomorrow)[0]!.lines.map(
        (line) => line.units / 10
      )
    ).toEqual([100, 150, 200, 150]);
    const before = summarizeNutritionDay(twoDays, date);
    const after = summarizeNutritionDay(moved, date);
    const tomorrowBefore = summarizeNutritionDay(twoDays, tomorrow);
    const tomorrowAfter = summarizeNutritionDay(moved, tomorrow);
    expect(after.actual).toEqual(before.actual);
    expect(after.actual.calories).toBe(280);
    expect(before.projected.calories - after.projected.calories).toBeCloseTo(
      298.3
    );
    expect(
      tomorrowAfter.projected.calories - tomorrowBefore.projected.calories
    ).toBeCloseTo(298.3);
    expect(after.unknown.has('fat')).toBe(true);
    expect(after.projectedUnknown.has('fat')).toBe(true);
    expect(after.remaining.fat).toBeNull();
    expect(tomorrowAfter.actual.calories).toBe(0);
  });

  it.each(['SKIPPED', 'MISSING'] as const)(
    'omits pending allocations after closing the meal as %s',
    (status) => {
      const initial = day();
      const morning = initial.meals[0]!;
      const closed = applyMealAction(initial, {
        type: 'close',
        mealId: morning.id,
        status
      });
      expect(
        getPendingPlannedMeals(closed, date).map(({ meal }) => meal.name)
      ).toEqual(['Bữa trưa', 'Bữa tối']);
      expect(summarizeNutritionDay(closed, date).actual.calories).toBe(0);
    }
  );

  it('moves, splits and confirms each gram at most once', () => {
    const initial = day();
    const [morning, noon, evening] = initial.meals;
    if (!morning || !noon || !evening) throw new Error('Expected three meals');
    const [rice, chicken] = mealGrams(initial, morning.id);
    if (!rice || !chicken) throw new Error('Expected the two breakfast items');
    const moved = applyMealAction(initial, {
      type: 'move',
      from: morning.id,
      to: noon.id,
      portions: [
        { id: rice.id, units: 1000 },
        { id: chicken.id, units: 1500 }
      ]
    });
    const split = applyMealAction(moved, {
      type: 'move',
      from: morning.id,
      to: evening.id,
      portions: [{ id: rice.id, units: 1000 }]
    });
    expect(mealGrams(split, morning.id)).toEqual([]);
    expect(summarizeNutritionDay(split, date).actual.calories).toBe(0);
    const confirm = {
      type: 'eat',
      mealId: noon.id,
      key: 'lunch',
      timestamp,
      portions: mealGrams(split, noon.id)
    } as const;
    const eaten = applyMealAction(split, confirm);
    expect(applyMealAction(eaten, confirm).mealItems).toEqual(eaten.mealItems);
    expect(summarizeNutritionDay(eaten, date).projected.calories).toBeCloseTo(
      2438.6
    );
    expect(
      eaten.mealItems.reduce((sum, item) => sum + (item.grams ?? 0), 0)
    ).toBe(1255);
  });

  it('separates missing portions, replacement, unknown macros and backdated records', () => {
    const initial = day();
    const [morning, noon] = initial.meals;
    if (!morning || !noon) throw new Error('Expected breakfast and lunch');
    const missing = applyMealAction(initial, {
      type: 'close',
      mealId: morning.id,
      status: 'MISSING'
    });
    expect(summarizeNutritionDay(missing, date).projected.calories).toBeCloseTo(
      2010.3
    );
    const replacement = applyMealAction(missing, {
      type: 'manual',
      mealId: noon.id,
      key: 'outside',
      timestamp,
      replace: true,
      name: 'Ăn ngoài',
      macros: { calories: 450, protein: 25, carbs: null, fat: null }
    });
    expect(summarizeNutritionDay(replacement, date).actual).toEqual({
      calories: 450,
      protein: 25,
      carbs: 0,
      fat: 0
    });
    expect(summarizeNutritionDay(replacement, date).remaining.fat).toBeNull();
    const next = buildDailyPlan(replacement, 'owner', tomorrow);
    const moved = applyMealAction(next, {
      type: 'move',
      from: noon.id,
      to: next.meals.find((m) => m.date === tomorrow)!.id
    });
    expect(summarizeNutritionDay(moved, date).actual.calories).toBe(450);
    expect(summarizeNutritionDay(moved, tomorrow).actual.calories).toBe(0);
  });

  it('rolls back invalid cross-meal allocations and restores an edited portion on removal', () => {
    const initial = day();
    const [morning, noon] = initial.meals;
    if (!morning || !noon) throw new Error('Expected breakfast and lunch');
    const [rice] = mealGrams(initial, morning.id);
    if (!rice) throw new Error('Expected rice');
    expect(() =>
      applyMealAction(initial, {
        type: 'move',
        from: morning.id,
        to: noon.id,
        portions: [{ id: rice.id, units: rice.units + 1 }]
      })
    ).toThrow('Lượng đã chọn');
    expect(mealGrams(initial, morning.id)[0]?.units).toBe(rice.units);
    const eaten = applyMealAction(initial, {
      type: 'eat',
      mealId: morning.id,
      key: 'eat-rice',
      timestamp,
      portions: [{ id: rice.id, units: 1000 }]
    });
    const itemId = eaten.mealItems[0]!.id;
    const edited = applyMealAction(eaten, {
      type: 'edit',
      itemId,
      mealId: morning.id,
      timestamp,
      grams: 75
    });
    expect(mealGrams(edited, morning.id)[0]?.units).toBe(1250);
    expect(summarizeNutritionDay(edited, date).actual.calories).toBeCloseTo(
      97.5
    );
    expect(
      mealGrams(
        applyMealAction(edited, { type: 'remove', itemId }),
        morning.id
      )[0]?.units
    ).toBe(rice.units);
  });

  it('replaces only one planned food and makes the released grams available', () => {
    const initial = day();
    const morning = initial.meals[0]!;
    const [rice, chicken] = mealGrams(initial, morning.id);
    if (!rice || !chicken) throw new Error('Expected the two breakfast items');
    const result = applyMealAction(initial, {
      type: 'replace-line',
      key: 'updated-rice',
      mealId: morning.id,
      portionId: rice.id,
      food: rice.food,
      units: 1150
    });
    expect(
      mealGrams(result, morning.id).map((line) => [line.id, line.units])
    ).toEqual([
      [chicken.id, 1500],
      ['updated-rice', 1150]
    ]);
    expect(
      freePortionUnits(
        result.nutritionPlan.portions.find(
          (portion) => portion.id === rice.id
        )!,
        result.mealItems
      )
    ).toBe(2000);
    expect(summarizeNutritionDay(result, date).actual.calories).toBe(0);
  });

  it('keeps a v1 log without inventing grams and round-trips v2 allocations and snapshots', () => {
    const old = createEmptyPersonalTracker('owner', 'Người tập');
    const template = old.mealTemplates[0]!;
    old.meals = [
      {
        ...template,
        id: 'legacy-meal',
        template_id: template.id,
        date,
        status: 'CONSUMED'
      }
    ];
    old.mealItems = [
      {
        id: 'legacy-food',
        meal_id: 'legacy-meal',
        name: 'Món cũ',
        calories: 110,
        protein: 7,
        carbs: 12,
        fat: 2,
        logged_at: timestamp
      }
    ];
    const legacyBackup = createBackupPayload(old);
    expect(legacyBackup.schema_version).toBe(1);
    const parsed = validateImportPayload(JSON.stringify(legacyBackup));
    if (!parsed.success) throw new Error(parsed.error);
    expect(parsed.data.mealItems[0]?.grams).toBeUndefined();
    expect(parsed.data.mealItems[0]?.calories).toBe(110);
    parsed.data.nutritionPlan.setup = createPersonalMealPrep([]);
    const prepared = buildDailyPlan(parsed.data, 'owner', date);
    const v2 = createBackupPayload(prepared);
    expect(v2.schema_version).toBe(2);
    const restored = validateImportPayload(JSON.stringify(v2));
    if (!restored.success) throw new Error(restored.error);
    expect(restored.data.nutritionPlan).toEqual(
      JSON.parse(JSON.stringify(prepared.nutritionPlan))
    );
    expect(restored.data.mealItems).toEqual(old.mealItems);
    v2.data.nutritionPlan.portions[0]!.allocations[0]!.units += 1;
    expect(validateImportPayload(JSON.stringify(v2)).success).toBe(false);
  });
});
