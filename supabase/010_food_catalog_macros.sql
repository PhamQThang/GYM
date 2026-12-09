begin;

alter policy food_catalog_read on public.food_catalog
  to authenticated using (source in ('vn', 'usda'));

notify pgrst, 'reload schema';
commit;
