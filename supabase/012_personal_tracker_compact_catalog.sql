begin;

alter table public.personal_tracker_states
  drop constraint if exists personal_tracker_backup_shape,
  add constraint personal_tracker_backup_shape check (coalesce(
    jsonb_typeof(payload) = 'object'
    and payload ->> 'app' = 'PULSE'
    and payload -> 'schema_version' in ('1'::jsonb, '2'::jsonb, '3'::jsonb)
    and jsonb_typeof(payload -> 'data') = 'object'
    and (payload -> 'schema_version' = '1'::jsonb or jsonb_typeof(payload -> 'data' -> 'nutritionPlan') = 'object')
    and (payload -> 'schema_version' <> '3'::jsonb or payload ->> 'catalog' = 'compact')
    and octet_length(payload::text) <= 10485760,
    false
  ));

commit;
