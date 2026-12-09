begin;

create table public.food_catalog (
  id text primary key,
  source text not null check (source in ('usda', 'ca', 'uk', 'vn')),
  source_food_id text not null check (btrim(source_food_id) <> ''),
  name text not null check (btrim(name) <> ''),
  name_vi text,
  name_en text not null check (btrim(name_en) <> ''),
  serving_size text not null default '100 g' check (serving_size = '100 g'),
  calories_per_serving numeric not null,
  protein_per_serving numeric not null,
  carbs_per_serving numeric not null,
  fat_per_serving numeric not null,
  nutrients jsonb not null default '{}'::jsonb check (jsonb_typeof(nutrients) = 'object'),
  food_type text not null,
  category text,
  carbohydrate_definition text not null,
  source_url text not null,
  license text not null,
  constraint food_catalog_source_identity check (id = source || ':' || source_food_id),
  constraint food_catalog_finite_macros check (
    least(calories_per_serving, protein_per_serving, carbs_per_serving, fat_per_serving) >= 0
    and greatest(calories_per_serving, protein_per_serving, carbs_per_serving, fat_per_serving) < 'Infinity'::numeric
  )
);

alter table public.food_catalog enable row level security;
revoke all on public.food_catalog from public, anon, authenticated, service_role;
grant select on public.food_catalog to authenticated;
grant select, insert, update on public.food_catalog to service_role;

-- Keep reference rows with unconfirmed redistribution terms available to administrators.
create policy food_catalog_read on public.food_catalog
  for select to authenticated using (source in ('usda', 'ca', 'uk'));

notify pgrst, 'reload schema';
commit;
