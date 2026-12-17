import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import {
  buildDailyPlan,
  emptyNutritionPlan,
  getPendingPlannedMeals
} from '@/src/features/nutrition/model/meal-planning';
import { createPersonalMealPrep } from '@/src/features/nutrition/model/meal-prep';
import { PendingMealCard } from '@/src/features/nutrition/ui/MealCard';

const date = '2026-12-09';
const plan = buildDailyPlan(
  {
    mealTemplates: [],
    meals: [],
    mealItems: [],
    nutritionPlan: {
      ...emptyNutritionPlan(),
      setup: createPersonalMealPrep([])
    }
  },
  'owner',
  date
);
const { meal, lines } = getPendingPlannedMeals(plan, date)[0]!;

it('combines matching portions and keeps the link to the detailed meal', () => {
  const markup = renderToStaticMarkup(
    <PendingMealCard
      meal={meal}
      lines={[...lines, { ...lines[0]!, id: 'extra', units: 250 }]}
      canLog
      isPast={false}
      onConfirm={() => {}}
    />
  );
  expect(markup).toContain('07:45');
  expect(markup).toContain('225 g');
  expect(markup).toContain('href="#meal-' + meal.id + '"');
  expect(markup).toContain('Ăn đúng kế hoạch');
});

it('offers backfill for past meals and no log button for future meals', () => {
  const props = { meal, lines, onConfirm: () => {} };
  expect(
    renderToStaticMarkup(<PendingMealCard {...props} isPast canLog />)
  ).toContain('Ghi bù theo kế hoạch');
  expect(
    renderToStaticMarkup(
      <PendingMealCard {...props} isPast={false} canLog={false} />
    )
  ).not.toContain('<button');
});

it('disables quick logging while a draft for this meal is open', () => {
  const markup = renderToStaticMarkup(
    <PendingMealCard
      meal={meal}
      lines={lines}
      isPast={false}
      canLog
      onConfirm={undefined}
    />
  );
  expect(markup).toMatch(/<button[^>]* disabled=""/);
});
