begin;

insert into public.food_catalog (
  id, source, source_food_id, name, name_en, calories_per_serving, protein_per_serving,
  carbs_per_serving, fat_per_serving, food_type, carbohydrate_definition, source_url, license
) values
  ('vn:vietnam-catalog-fixture', 'vn', 'vietnam-catalog-fixture', 'Gạo nếp cái', 'Glutinous rice', 345.9, 8.6,
    74.5, 1.5, 'vietnam_smiling_reference', 'Total carbohydrate by difference', 'https://example.test/vn', 'Unspecified'),
  ('usda:vietnam-catalog-fixture', 'usda', 'vietnam-catalog-fixture', 'Cơm trắng', 'Cooked rice', 130, 2.69,
    28.17, 0.28, 'sr_legacy_food', 'Total carbohydrate by difference', 'https://example.test/usda', 'CC0 1.0');

set local role authenticated;

do $$
begin
  if not exists (select from public.food_catalog where id = 'vn:vietnam-catalog-fixture')
    or exists (select from public.food_catalog where source <> 'vn') then
    raise exception 'The catalog must return Vietnamese records only';
  end if;
end;
$$;

rollback;
