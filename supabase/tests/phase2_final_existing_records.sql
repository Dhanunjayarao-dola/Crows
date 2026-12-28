-- Read-only metadata and aggregate fingerprints. No row contents are returned.
with relations as (
 select c.oid,n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity,c.relacl::text
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','crow_private') and c.relkind in ('r','p','v','m','S')
), defs as (
 select 'relation' kind, nspname||'.'||relname name,
   concat_ws('|',relrowsecurity,relforcerowsecurity,relacl) definition from relations
 union all
 select 'column',r.nspname||'.'||r.relname||'.'||a.attname,
   concat_ws('|',format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attacl::text,
     pg_get_expr(d.adbin,d.adrelid)) from relations r join pg_attribute a on a.attrelid=r.oid
   left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
   where a.attnum>0 and not a.attisdropped
 union all
 select 'constraint',r.nspname||'.'||r.relname||'.'||k.conname,pg_get_constraintdef(k.oid)
   from relations r join pg_constraint k on k.conrelid=r.oid
 union all
 select 'index',schemaname||'.'||indexname,indexdef from pg_indexes where schemaname in ('public','crow_private')
 union all
 select 'policy',schemaname||'.'||tablename||'.'||policyname,
   concat_ws('|',cmd,roles::text,qual,with_check,permissive) from pg_policies where schemaname in ('public','crow_private')
 union all
 select 'function',n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
   concat_ws('|',pg_get_functiondef(p.oid),p.proacl::text,pg_get_userbyid(p.proowner))
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname in ('public','crow_private') and p.prokind in ('f','p')
 union all
 select 'trigger',n.nspname||'.'||c.relname||'.'||t.tgname,pg_get_triggerdef(t.oid)
   from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
   where not t.tgisinternal and (n.nspname in ('public','crow_private') or (n.nspname='auth' and c.relname='users'))
 union all
 select 'event',e.evtname,concat_ws('|',e.evtevent,e.evtenabled,e.evttags::text,
   pg_get_userbyid(e.evtowner),pg_get_functiondef(e.evtfoid)) from pg_event_trigger e
 union all
 select 'storage_policy',schemaname||'.'||tablename||'.'||policyname,
   concat_ws('|',cmd,roles::text,qual,with_check,permissive) from pg_policies where schemaname='storage'
), records as (
 select 'preparation_tasks' name,to_jsonb(t)::text row_data from public.preparation_tasks t
 union all select 'preparation_targets',to_jsonb(t)::text from public.preparation_targets t
 union all select 'profiles',to_jsonb(t)::text from public.profiles t
 union all select 'user_roles',to_jsonb(t)::text from public.user_roles t
 union all select 'creator_profiles',to_jsonb(t)::text from public.creator_profiles t
 union all select 'institutes',to_jsonb(t)::text from public.institutes t
 union all select 'institute_members',to_jsonb(t)::text from public.institute_members t
 union all select 'faculty_profiles',to_jsonb(t)::text from public.faculty_profiles t
 union all select 'invites',to_jsonb(t)::text from crow_private.invites t
 union all select 'exams',to_jsonb(t)::text from public.exams t
 union all select 'subjects',to_jsonb(t)::text from public.subjects t
 union all select 'exam_subjects',to_jsonb(t)::text from public.exam_subjects t
 union all select 'languages',to_jsonb(t)::text from public.languages t
 union all select 'audit_logs',to_jsonb(t)::text from public.audit_logs t
 union all select 'verification_requests',to_jsonb(t)::text from public.verification_requests t
 union all select 'notifications',to_jsonb(t)::text from public.notifications t

 union all select 'canonical_topics',to_jsonb(t)::text from public.canonical_topics t
 union all select 'syllabuses',to_jsonb(t)::text from public.syllabuses t
 union all select 'syllabus_items',to_jsonb(t)::text from public.syllabus_items t
 union all select 'topic_progress',to_jsonb(t)::text from public.topic_progress t
 union all select 'syllabus_item_progress',to_jsonb(t)::text from public.syllabus_item_progress t
 union all select 'personal_roadmaps',to_jsonb(t)::text from public.personal_roadmaps t
 union all select 'roadmap_items',to_jsonb(t)::text from public.roadmap_items t
 union all select 'timetable_rules',to_jsonb(t)::text from public.timetable_rules t
 union all select 'timetable_rule_revisions',to_jsonb(t)::text from public.timetable_rule_revisions t
 union all select 'task_schedule_events',to_jsonb(t)::text from public.task_schedule_events t
 union all select 'auth_identity',jsonb_build_array(id,email_confirmed_at,banned_until)::text from auth.users
 union all select 'storage_buckets',to_jsonb(t)::text from storage.buckets t where id <> 'crow-study-pdfs'
 union all select 'storage_objects',to_jsonb(t)::text from storage.objects t
), hashes as (
 select name,count(*) count,md5(string_agg(row_data,',' order by row_data)) fingerprint from records group by name
)
select jsonb_build_object('checked_at',now(),
 'schema_security',(select jsonb_object_agg(kind,hash) from (
   select kind,md5(string_agg(name||'|'||coalesce(definition,''),E'\n' order by name)) hash from defs group by kind) d),
 'records',(select jsonb_object_agg(name,jsonb_build_object('count',count,'fingerprint',fingerprint)) from hashes),
 'auth_user_count',(select count(*) from auth.users),
 'phase2a_absent',to_regclass('public.canonical_topics') is null
   and to_regclass('public.syllabuses') is null and to_regprocedure('public.crow_preparation_change(text,jsonb)') is null,
 'history',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations)
) as baseline;
