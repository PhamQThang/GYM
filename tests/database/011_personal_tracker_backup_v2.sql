begin;
insert into auth.users (id, email)
values ('71000000-0000-4000-8000-000000000001', 'prep@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '71000000-0000-4000-8000-000000000001', true);
insert into public.personal_tracker_states (owner_id, payload)
values (auth.uid(), '{"app":"PULSE","schema_version":1,"data":{}}');

update public.personal_tracker_states
set payload = '{"app":"PULSE","schema_version":2,"data":{"nutritionPlan":{"setup":null,"days":{},"portions":[]}}}'
where owner_id = auth.uid() and revision = 1;

do $$
begin
  if not exists (select from public.personal_tracker_states where owner_id = auth.uid()
    and revision = 2 and payload -> 'schema_version' = '2'::jsonb) then
    raise exception 'A v1 tracker could not be upgraded to v2';
  end if;
  begin
    update public.personal_tracker_states set payload = '{"app":"PULSE","schema_version":2,"data":{}}'
    where owner_id = auth.uid();
    raise exception 'A v2 tracker was saved without its nutrition plan';
  exception when check_violation then
    null;
  end;
end;
$$;
rollback;
