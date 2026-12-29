-- Read-only review of event-trigger side effects before the rollback rehearsal.
select e.evtname,e.evtenabled,l.lanname,p.prosecdef,
  md5(p.prosrc) as source_hash,
  p.prosrc ~* '(https?://|net\\.|http_|dblink|pg_send|copy[[:space:]]+.*program|lo_export|pg_write)' as external_effect_indicator,
  p.prosrc ~* 'alter[[:space:]]+table|enable[[:space:]]+row[[:space:]]+level[[:space:]]+security' as alters_table
from pg_event_trigger e join pg_proc p on p.oid=e.evtfoid join pg_language l on l.oid=p.prolang
where e.evtenabled<>'D' order by e.evtname;
