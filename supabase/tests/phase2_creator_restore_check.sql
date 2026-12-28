-- Read-only aggregate check after the operator-approved temporary mode switch.
select jsonb_build_object(
 'private_creators',(select count(*) from public.creator_profiles where preparation_mode='private'),
 'public_creators',(select count(*) from public.creator_profiles where preparation_mode='public'),
 'update_triggers',(select coalesce(jsonb_agg(jsonb_build_object('name',t.tgname,
   'updates_timestamp',pg_get_functiondef(p.oid) ilike '%updated_at%')),'[]'::jsonb)
   from pg_trigger t join pg_proc p on p.oid=t.tgfoid
   where t.tgrelid='public.creator_profiles'::regclass and not t.tgisinternal)
) as result;
