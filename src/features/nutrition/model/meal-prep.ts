import type { FoodBasis, Macros, MealPrep, RecipeLine } from './meal-planning';

const rice: FoodBasis = {
  id: 'usda:168878',
  name: 'Cơm trắng gạo hạt dài, chín',
  grams: 100,
  macros: { calories: 130, protein: 2.69, carbs: 28.17, fat: 0.28 }
};
const chicken: FoodBasis = {
  id: 'usda:2646170',
  name: 'Ức gà bỏ da, sống',
  grams: 100,
  macros: { calories: 112.2, protein: 22.53, carbs: 0, fat: 1.93 }
};
const egg: FoodBasis = {
  id: 'usda:173424',
  name: 'Trứng gà luộc, bỏ vỏ',
  grams: 100,
  macros: { calories: 155, protein: 12.58, carbs: 1.12, fat: 10.61 }
};
const greens: FoodBasis = {
  id: 'vn:4083',
  name: 'Rau muống, sống',
  grams: 100,
  macros: { calories: 22.8, protein: 3.2, carbs: 2.5, fat: 0 }
};
const oil: FoodBasis = {
  id: 'usda:171411',
  name: 'Dầu đậu nành',
  grams: 100,
  macros: { calories: 884, protein: 0, carbs: 0, fat: 100 }
};

export const personalMealReference: Macros = {
  calories: 2418,
  protein: 183.3,
  carbs: 300.6,
  fat: 53.7
};

export function createPersonalMealPrep(catalog: FoodBasis[]): MealPrep {
  const line = (
    basis: FoodBasis,
    grams: number,
    estimated = false,
    countLabel?: string
  ): RecipeLine => ({
    food: {
      ...(catalog.find((food) => food.id === basis.id) ?? basis),
      estimated
    },
    units: grams * 10,
    ...(countLabel && { countLabel })
  });
  return {
    reference: personalMealReference,
    meals: [
      {
        name: 'Bữa sáng',
        time: '07:45',
        lines: [line(rice, 200), line(chicken, 150)]
      },
      {
        name: 'Bữa trưa',
        time: '12:30',
        lines: [
          line(rice, 500),
          line(chicken, 200),
          line(egg, 150, true, '3 quả'),
          line(greens, 150, true),
          line(oil, 5)
        ]
      },
      {
        name: 'Bữa tối',
        time: '20:00',
        lines: [
          line(rice, 300),
          line(chicken, 150),
          line(egg, 150, true, '3 quả'),
          line(greens, 150, true)
        ]
      }
    ]
  };
}
