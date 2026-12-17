begin;

insert into auth.users (id, email) values
  ('73000000-0000-4000-8000-000000000001', 'swap-a@example.test'),
  ('73000000-0000-4000-8000-000000000002', 'swap-b@example.test');

do $$
begin
  if has_function_privilege('anon', 'public.consume_workout_swap_quota()', 'execute')
    or has_function_privilege('anon', 'workout_private.consume_workout_swap_quota()', 'execute') then
    raise exception 'Anonymous callers can consume quota';
  end if;

  if not (select relrowsecurity from pg_class where oid = 'workout_private.swap_quota'::regclass)
    or has_table_privilege('anon', 'workout_private.swap_quota', 'select, insert, update, delete, truncate')
    or has_table_privilege('authenticated', 'workout_private.swap_quota', 'select, insert, update, delete, truncate')
    or has_schema_privilege('authenticated', 'workout_private', 'create') then
    raise exception 'Quota storage must be private and protected by RLS';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  if public.consume_workout_swap_quota() is distinct from false then
    raise exception 'Missing user identity received quota';
  end if;
end;
$$;

-- Force the session's date to disagree with UTC.
select set_config('TimeZone', case when extract(hour from statement_timestamp() at time zone 'UTC') < 12
  then 'Etc/GMT+12' else 'Etc/GMT-12' end, true);
select set_config('request.jwt.claim.sub', '73000000-0000-4000-8000-000000000001', true);
do $$
begin
  for attempt in 1..5 loop
    if public.consume_workout_swap_quota() is distinct from true then
      raise exception 'Valid attempt % rejected', attempt;
    end if;
  end loop;
  if public.consume_workout_swap_quota() is distinct from false then
    raise exception 'Sixth attempt accepted';
  end if;

  begin
    delete from workout_private.swap_quota where owner_id = auth.uid();
    raise exception 'Account could directly reset its quota';
  exception when insufficient_privilege then
    null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', '73000000-0000-4000-8000-000000000002', true);
do $$
begin
  if public.consume_workout_swap_quota() is distinct from true then
    raise exception 'Second account shared the first account quota';
  end if;
end;
$$;

reset role;
do $$
begin
  if not exists (select from workout_private.swap_quota
    where owner_id = '73000000-0000-4000-8000-000000000001'
      and utc_day = (statement_timestamp() at time zone 'UTC')::date and used = 5) then
    raise exception 'Unexpected count or quota day';
  end if;
end;
$$;

-- Simulate yesterday's exhausted account without a user-controlled clock.
update workout_private.swap_quota set utc_day = utc_day - 1
where owner_id = '73000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub', '73000000-0000-4000-8000-000000000001', true);
do $$
begin
  if public.consume_workout_swap_quota() is distinct from true then
    raise exception 'First request on a new UTC day rejected';
  end if;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from workout_private.swap_quota
    where owner_id in ('73000000-0000-4000-8000-000000000001', '73000000-0000-4000-8000-000000000002')
      and utc_day = (statement_timestamp() at time zone 'UTC')::date and used = 1) <> 2 then
    raise exception 'Rollover did not reset only the expired account';
  end if;
end;
$$;

rollback;
