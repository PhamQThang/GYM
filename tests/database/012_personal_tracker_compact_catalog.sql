begin;
insert into auth.users (id, email)
values ('72000000-0000-4000-8000-000000000001', 'compact@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '72000000-0000-4000-8000-000000000001', true);

do $$
declare
  v3 jsonb := '{"app":"PULSE","schema_version":3,"catalog":"compact","data":{"nutritionPlan":{"setup":null,"days":{},"portions":[]},"exercises":[]}}';
  invalid_payload jsonb;
begin
  insert into public.personal_tracker_states (owner_id, payload)
  values (auth.uid(), v3);

  update public.personal_tracker_states
  set payload = v3 || '{"exported_at":"2026-12-10T05:00:00Z"}'::jsonb
  where owner_id = auth.uid() and revision = 1;
  if not exists (select from public.personal_tracker_states where owner_id = auth.uid()
    and revision = 2 and payload ->> 'catalog' = 'compact') then
    raise exception 'A valid compact tracker could not be updated';
  end if;

  foreach invalid_payload in array array[
    v3 #- '{data,nutritionPlan}',
    jsonb_set(v3, '{data,nutritionPlan}', '[]'::jsonb),
    v3 - 'catalog',
    v3 || '{"schema_version":4}'::jsonb,
    v3 || jsonb_build_object('padding', repeat('x', 10485760))
  ] loop
    begin
      update public.personal_tracker_states set payload = invalid_payload where owner_id = auth.uid();
      raise exception 'An invalid compact tracker was accepted';
    exception when check_violation then
      null;
    end;
  end loop;

  update public.personal_tracker_states
  set payload = '{"app":"PULSE","schema_version":1,"data":{}}'
  where owner_id = auth.uid() and revision = 2;
  update public.personal_tracker_states
  set payload = '{"app":"PULSE","schema_version":2,"data":{"nutritionPlan":{"setup":null,"days":{},"portions":[]}}}'
  where owner_id = auth.uid() and revision = 3;
  if not exists (select from public.personal_tracker_states where owner_id = auth.uid()
    and revision = 4 and payload -> 'schema_version' = '2'::jsonb) then
    raise exception 'A v1 or v2 tracker could not be saved after the compact migration';
  end if;
end;
$$;
rollback;
