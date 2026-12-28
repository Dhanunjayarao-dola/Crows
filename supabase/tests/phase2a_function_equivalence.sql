-- Read-only source-body hashes for functions introduced by migration 003.
select jsonb_object_agg(n.nspname||'.'||p.proname,md5(p.prosrc)) as function_hashes
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where (n.nspname='public' and p.proname in ('crow_preparation_change','crow_preparation_workspace'))
 or (n.nspname='crow_private' and p.proname in ('prep_refs','validate_recurrence',
 'recurrence_matches','guard_cancelled_task','validate_syllabus_item','validate_syllabus_scope','guard_mapped_topic'));
