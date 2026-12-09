begin;

insert into public.food_catalog (
  id, source, source_food_id, name, name_en, calories_per_serving, protein_per_serving,
  carbs_per_serving, fat_per_serving, food_type, carbohydrate_definition, source_url, license
) values
  ('usda:fixture', 'usda', 'fixture', 'Cơm trắng', 'Cooked rice', 130, 2.69,
    28.17, 0.28, 'sr_legacy_food', 'Total carbohydrate by difference', 'https://example.test/usda', 'CC0 1.0'),
  ('vn:fixture', 'vn', 'fixture', 'Gạo nếp cái', 'Glutinous rice', 345.9, 8.6,
    74.5, 1.5, 'vietnam_smiling_reference', 'Total carbohydrate by difference', 'https://example.test/vn', 'Unspecified');

do $$
begin
  begin
    update public.food_catalog set protein_per_serving = 'NaN'::numeric where id = 'usda:fixture';
    raise exception 'Catalog accepted a nonfinite macro';
  exception when check_violation then
    null;
  end;
  begin
    update public.food_catalog set id = 'ca:mismatch' where id = 'usda:fixture';
    raise exception 'Catalog accepted a mismatched source identifier';
  exception when check_violation then
    null;
  end;
end;
$$;

set local role authenticated;

do $$
begin
  if (select count(*) from public.food_catalog where source_food_id = 'fixture') <> 1
    or not exists (select from public.food_catalog where id = 'usda:fixture') then
    raise exception 'Catalog did not expose exactly the reusable source to signed-in users';
  end if;
  begin
    update public.food_catalog set name = 'Modified' where id = 'usda:fixture';
    raise exception 'Signed-in users can change the shared catalog';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

set local role anon;

do $$
begin
  begin
    perform id from public.food_catalog limit 1;
    raise exception 'Anonymous role can access the catalog';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

set local role service_role;

do $$
begin
  if (select count(*) from public.food_catalog where source_food_id = 'fixture') <> 2 then
    raise exception 'Service role cannot read all imported sources';
  end if;
  update public.food_catalog set category = 'Grains' where id = 'usda:fixture';
  if not found then
    raise exception 'Service role cannot refresh imported rows';
  end if;
end;
$$;

rollback;
