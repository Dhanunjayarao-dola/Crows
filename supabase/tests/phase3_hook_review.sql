-- Read-only. Inspect database-side triggers without returning function bodies or secrets.
select jsonb_build_object(
  'eligible_creators',(select count(*) from public.profiles p join auth.users u on u.id=p.id
    join public.user_roles r on r.user_id=p.id and r.role_code='individual_creator'
    join public.creator_profiles c on c.user_id=p.id
    where p.account_status='active' and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())),
  'eligible_students',(select count(distinct p.id) from public.profiles p join auth.users u on u.id=p.id
    join public.user_roles r on r.user_id=p.id and r.role_code='student'
    where p.account_status='active' and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())),
  'triggers',(select jsonb_agg(jsonb_build_object('table',n.nspname||'.'||c.relname,'name',t.tgname,
    'function',p.oid::regprocedure::text,'enabled',t.tgenabled,'hash',md5(p.prosrc),
    'language',l.lanname,'security_definer',p.prosecdef,
    'external_indicator',p.prosrc ~* '(https?://|net[.]|http_|dblink|pg_send|pg_notify|copy[[:space:]]+.*program|lo_export|pg_write|vault|webhook)',
    'dynamic_sql',p.prosrc ~* '\\mexecute\\M') order by n.nspname,c.relname,t.tgname)
    from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
    join pg_proc p on p.oid=t.tgfoid join pg_language l on l.oid=p.prolang
    where not t.tgisinternal and (n.nspname in ('public','crow_private') or c.oid='auth.users'::regclass)),
  'event_triggers',(select jsonb_agg(jsonb_build_object('name',e.evtname,'enabled',e.evtenabled,
    'hash',md5(p.prosrc),'external_indicator',p.prosrc ~* '(https?://|net[.]|http_|dblink|pg_send|copy[[:space:]]+.*program|lo_export|pg_write|vault|webhook)')
    order by e.evtname) from pg_event_trigger e join pg_proc p on p.oid=e.evtfoid where e.evtenabled<>'D')
) as review;
