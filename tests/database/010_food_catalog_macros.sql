begin;

insert into public.food_catalog (
  id, source, source_food_id, name, name_en, calories_per_serving, protein_per_serving,
  carbs_per_serving, fat_per_serving, food_type, carbohydrate_definition, source_url, license
) values
  ('vn:macro-fixture', 'vn', 'macro-fixture', 'Giò lụa', 'Vietnamese pork sausage',
    136, 21.5, 0, 5.5, 'vietnam_food_composition_table_2007', 'As reported', 'https://example.test/vn', 'Unspecified'),
  ('usda:macro-fixture', 'usda', 'macro-fixture', 'Nạc vai lợn, sống', 'Pork shoulder, lean, raw',
    132, 18.73, 0, 5.71, 'sr_legacy_food', 'By difference', 'https://example.test/usda', 'CC0 1.0'),
  ('ca:macro-fixture', 'ca', 'macro-fixture', 'Mẫu ngoài danh mục', 'Excluded source',
    130, 2.69, 28.17, 0.28, 'canadian_nutrient_file', 'By difference', 'https://example.test/ca', 'Open data');

set local role authenticated;

do $$
begin
  if (select count(*) from public.food_catalog where source_food_id = 'macro-fixture') <> 2
    or not exists (select from public.food_catalog where id = 'vn:macro-fixture')
    or not exists (select from public.food_catalog where id = 'usda:macro-fixture') then
    raise exception 'The catalog must return selected Vietnamese foods and USDA cuts';
  end if;
end;
$$;

rollback;
