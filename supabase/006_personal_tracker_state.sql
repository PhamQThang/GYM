begin;

create table if not exists public.personal_tracker_states (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  constraint personal_tracker_backup_shape check (coalesce(
    jsonb_typeof(payload) = 'object'
    and payload ->> 'app' = 'PULSE'
    and payload -> 'schema_version' = '1'::jsonb
    and jsonb_typeof(payload -> 'data') = 'object'
    and octet_length(payload::text) <= 10485760,
    false
  ))
);

alter table public.personal_tracker_states enable row level security;
revoke all on public.personal_tracker_states from public, anon, authenticated;
grant select, insert (owner_id, payload), update (payload) on public.personal_tracker_states to authenticated;

do $$
begin
  if not exists (select from pg_policies where schemaname = 'public'
    and tablename = 'personal_tracker_states' and policyname = 'personal_tracker_select') then
    create policy personal_tracker_select on public.personal_tracker_states
      for select to authenticated using (owner_id = (select auth.uid()));
  end if;
  if not exists (select from pg_policies where schemaname = 'public'
    and tablename = 'personal_tracker_states' and policyname = 'personal_tracker_insert') then
    create policy personal_tracker_insert on public.personal_tracker_states
      for insert to authenticated with check (owner_id = (select auth.uid()));
  end if;
  if not exists (select from pg_policies where schemaname = 'public'
    and tablename = 'personal_tracker_states' and policyname = 'personal_tracker_update') then
    create policy personal_tracker_update on public.personal_tracker_states
      for update to authenticated using (owner_id = (select auth.uid()))
      with check (owner_id = (select auth.uid()));
  end if;
end;
$$;

create or replace function public.stamp_personal_tracker_state()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function public.stamp_personal_tracker_state() from public, anon, authenticated;

create or replace trigger personal_tracker_stamp before update on public.personal_tracker_states
  for each row execute function public.stamp_personal_tracker_state();

notify pgrst, 'reload schema';
commit;
