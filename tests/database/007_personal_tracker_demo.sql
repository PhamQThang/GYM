begin;

insert into auth.users (id, email) values
  ('70000000-0000-4000-8000-000000000011', 'demo-owner@example.test'),
  ('70000000-0000-4000-8000-000000000012', 'demo-other@example.test');

set local role authenticated;
select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-000000000011', true);

insert into public.personal_tracker_states (owner_id, payload)
values (auth.uid(), '{"app":"PULSE","schema_version":1,"data":{"label":"Personal"}}');

insert into public.personal_tracker_demo_states (owner_id, payload)
values (auth.uid(), '{"app":"PULSE","schema_version":1,"data":{}}');

update public.personal_tracker_demo_states set payload = '{"app":"PULSE","schema_version":1,"data":{"label":"Demo"}}'
  where owner_id = auth.uid() and revision = 1;

do $$ begin
  if (select revision from public.personal_tracker_demo_states where owner_id = auth.uid()) is distinct from 2 then
    raise exception 'Demo revision did not advance';
  end if;
  if (select payload->'data'->>'label' from public.personal_tracker_states where owner_id = auth.uid()) is distinct from 'Personal' then
    raise exception 'Demo edit changed personal data';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '70000000-0000-4000-8000-000000000012', true);
do $$ begin
  if exists (select from public.personal_tracker_demo_states) then
    raise exception 'Another account read the demo';
  end if;
end $$;

reset role;
set local role anon;
do $$ begin
  begin
    perform payload from public.personal_tracker_demo_states;
    raise exception 'Anonymous demo read succeeded';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
