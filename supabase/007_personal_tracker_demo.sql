begin;

create table if not exists public.personal_tracker_demo_states (
  like public.personal_tracker_states including all,
  foreign key (owner_id) references auth.users(id) on delete cascade
);

alter table public.personal_tracker_demo_states enable row level security;
revoke all on public.personal_tracker_demo_states from public, anon, authenticated;
grant select, insert (owner_id, payload), update (payload) on public.personal_tracker_demo_states to authenticated;

do $$
begin
  if not exists (select from pg_policies where schemaname = 'public'
    and tablename = 'personal_tracker_demo_states' and policyname = 'personal_demo_select') then
    create policy personal_demo_select on public.personal_tracker_demo_states
      for select to authenticated using (owner_id = (select auth.uid()));
  end if;
  if not exists (select from pg_policies where schemaname = 'public'
    and tablename = 'personal_tracker_demo_states' and policyname = 'personal_demo_insert') then
    create policy personal_demo_insert on public.personal_tracker_demo_states
      for insert to authenticated with check (owner_id = (select auth.uid()));
  end if;
  if not exists (select from pg_policies where schemaname = 'public'
    and tablename = 'personal_tracker_demo_states' and policyname = 'personal_demo_update') then
    create policy personal_demo_update on public.personal_tracker_demo_states
      for update to authenticated using (owner_id = (select auth.uid()))
      with check (owner_id = (select auth.uid()));
  end if;
end;
$$;

create or replace trigger personal_tracker_stamp before update on public.personal_tracker_demo_states
  for each row execute function public.stamp_personal_tracker_state();

notify pgrst, 'reload schema';
commit;
