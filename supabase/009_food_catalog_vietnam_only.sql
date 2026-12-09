begin;

alter policy food_catalog_read on public.food_catalog
  to authenticated using (source = 'vn');

notify pgrst, 'reload schema';
commit;
