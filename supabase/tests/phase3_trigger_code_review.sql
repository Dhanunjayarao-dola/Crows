-- Capture only in process memory for static review. Do not print source bodies.
select e.evtname as name,p.prosrc as source from pg_event_trigger e
join pg_proc p on p.oid=e.evtfoid where e.evtenabled<>'D'
union all
select 'crow_private.actor',p.prosrc from pg_proc p where p.oid='crow_private.actor()'::regprocedure
union all
select 'handle_new_auth_user',p.prosrc from pg_proc p where p.oid='public.handle_new_auth_user()'::regprocedure
union all
select n.nspname||'.'||p.proname,p.prosrc from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='extensions' and p.proname='apply_pg_net_grants';
