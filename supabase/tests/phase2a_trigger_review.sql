-- Read-only trigger function definitions for local review. Do not publish raw definitions.
with f as (
 select e.evtname as trigger_name,e.evtevent as event,e.evtenabled as enabled,e.evtfoid as function_oid
 from pg_event_trigger e
 union all
 select n.nspname||'.'||c.relname||'.'||t.tgname,'table',t.tgenabled,t.tgfoid
 from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
 where not t.tgisinternal and (n.nspname in ('public','crow_private') or
   (n.nspname='auth' and c.relname='users'))
)
select jsonb_agg(jsonb_build_object('trigger',f.trigger_name,'event',f.event,'enabled',f.enabled,
 'function',n.nspname||'.'||p.proname,'owner',pg_get_userbyid(p.proowner),
 'definition',pg_get_functiondef(p.oid)) order by f.trigger_name) as triggers
from f join pg_proc p on p.oid=f.function_oid join pg_namespace n on n.oid=p.pronamespace;
