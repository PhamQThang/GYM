begin;

insert into auth.users (id, email) values
  ('70000000-0000-4000-8000-000000000001', 'personal-owner@example.test'),
  ('70000000-0000-4000-8000-000000000002', 'personal-other@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-000000000001', true);

insert into public.personal_tracker_states (owner_id, payload)
values (auth.uid(), '{"app":"PULSE","schema_version":1,"data":{"workoutHistory":[]}}');

do $$
declare
  affected integer;
  version bigint;
begin
  update public.personal_tracker_states
  set payload = '{"app":"PULSE","schema_version":1,"data":{"workoutHistory":[{}]}}'
  where owner_id = auth.uid() and revision = 1 returning revision into version;
  if version is distinct from 2 then raise exception 'Owner write did not advance revision'; end if;

  update public.personal_tracker_states
  set payload = '{"app":"PULSE","schema_version":1,"data":{}}'
  where owner_id = auth.uid() and revision = 1;
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Stale write replaced the backup'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-000000000002', true);
do $$
declare
  affected integer;
begin
  if exists (select from public.personal_tracker_states) then raise exception 'Another account read private data'; end if;
  update public.personal_tracker_states set payload = '{"app":"PULSE","schema_version":1,"data":{}}';
  get diagnostics affected = row_count;
  if affected <> 0 then raise exception 'Another account edited private data'; end if;
  begin
    insert into public.personal_tracker_states (owner_id, payload)
      values ('70000000-0000-4000-8000-000000000001', '{"app":"PULSE","schema_version":1,"data":{}}');
    raise exception 'Another account inserted data for the owner';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
set local role anon;
do $$ begin
  begin
    perform payload from public.personal_tracker_states;
    raise exception 'Anonymous read succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
