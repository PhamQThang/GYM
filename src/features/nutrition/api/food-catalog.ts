import { queryOptions } from '@tanstack/react-query';
import type { Food } from '../../tracker/model/types';
import type { FoodBasis } from '../model/meal-planning';

export function foodCatalogQuery(owner: string) {
  return queryOptions({
    queryKey: ['food-catalog', owner] as const,
    staleTime: 30 * 60 * 1000,
    retry: 1,
    queryFn: async ({ signal }): Promise<FoodBasis[]> => {
      const { supabase } = await import('../../../shared/api/supabase');
      const { data, error } = await supabase
        .from('food_catalog')
        .select(
          'id,name,name_vi,calories_per_serving,protein_per_serving,carbs_per_serving,fat_per_serving'
        )
        .order('name')
        .abortSignal(signal);
      if (error) throw new Error('Chưa tải được danh mục thực phẩm.');
      return data.map((row) => ({
        id: row.id,
        name: row.name_vi ?? row.name,
        grams: 100,
        macros: {
          calories: row.calories_per_serving,
          protein: row.protein_per_serving,
          carbs: row.carbs_per_serving,
          fat: row.fat_per_serving
        }
      }));
    }
  });
}

export function customFoodBasis(foods: Food[]): FoodBasis[] {
  return foods.flatMap((row) => {
    const match = /(?:^|\()\s*(\d+(?:[.,]\d+)?)\s*g\s*\)?$/i.exec(
      row.serving_size.trim()
    );
    const grams = match?.[1] ? Number(match[1].replace(',', '.')) : 0;
    if (
      (row.is_system && !row.is_modified) ||
      !Number.isFinite(grams) ||
      grams <= 0
    )
      return [];
    return [
      {
        id: row.id,
        name: row.name,
        grams,
        macros: {
          calories: row.calories_per_serving,
          protein: row.protein_per_serving,
          carbs: row.carbs_per_serving,
          fat: row.fat_per_serving
        }
      }
    ];
  });
}
