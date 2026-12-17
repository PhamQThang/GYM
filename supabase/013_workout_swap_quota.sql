begin;

create schema if not exists workout_private;
revoke all on schema workout_private from public, anon, authenticated;
grant usage on schema workout_private to authenticated;

create table if not exists workout_private.swap_quota (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  utc_day date not null,
  used smallint not null check (used between 1 and 5)
);

alter table workout_private.swap_quota enable row level security;
revoke all on workout_private.swap_quota from public, anon, authenticated;

-- Only the owner of this private function can write the counter. No caller-supplied
-- account, clock, or limit. Reserve a request before contacting the provider.
create or replace function workout_private.consume_workout_swap_quota()
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null then
    return false;
  end if;

  -- Concurrent requests serialize on the owner's row. Never roll a day back
  -- if an older request was waiting on the row across midnight.
  insert into workout_private.swap_quota as quota (owner_id, utc_day, used)
  values (caller, (statement_timestamp() at time zone 'UTC')::date, 1)
  on conflict (owner_id) do update
    set utc_day = excluded.utc_day,
        used = case when quota.utc_day < excluded.utc_day then 1 else quota.used + 1 end
    where quota.utc_day < excluded.utc_day
      or (quota.utc_day = excluded.utc_day and quota.used < 5);

  return found;
end;
$$;

create or replace function public.consume_workout_swap_quota()
returns boolean language sql volatile security invoker set search_path = '' as $$
  select workout_private.consume_workout_swap_quota();
$$;

revoke all on function workout_private.consume_workout_swap_quota() from public, anon, authenticated;
revoke all on function public.consume_workout_swap_quota() from public, anon, authenticated;
grant execute on function workout_private.consume_workout_swap_quota() to authenticated;
grant execute on function public.consume_workout_swap_quota() to authenticated;

notify pgrst, 'reload schema';
commit;
