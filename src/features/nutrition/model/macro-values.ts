import type { MealItem } from '../../tracker/model/types';

export const macroKeys = ['calories', 'protein', 'carbs', 'fat'] as const;
export type MacroKey = (typeof macroKeys)[number];
export type Macros = Record<MacroKey, number>;
export type AvailableMacros = Record<MacroKey, number | null>;

export function loggedMacros(items: MealItem[]) {
  const totals: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const unknown = new Set<MacroKey>();
  for (const item of items) {
    for (const key of macroKeys) {
      if (item.unknown_macros?.includes(key)) unknown.add(key);
      else totals[key] += item[key];
    }
  }
  return { totals, unknown };
}
