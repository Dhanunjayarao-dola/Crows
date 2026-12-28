-- Read-only metadata and aggregate fingerprints. No row contents are returned.
with relations as (
 select c.oid,n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity,c.relacl::text
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','crow_private') and not (n.nspname='public' and c.relname=any(array['canonical_topics','syllabuses','syllabus_items','topic_progress','syllabus_item_progress','personal_roadmaps','roadmap_items','timetable_rules','timetable_rule_revisions','task_schedule_events'])) and c.relkind in ('r','p','v','m','S')
), defs as (
 select 'relation' kind, nspname||'.'||relname name,
   concat_ws('|',relrowsecurity,relforcerowsecurity,relacl) definition from relations
 union all
 select 'column',r.nspname||'.'||r.relname||'.'||a.attname,
   concat_ws('|',format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attacl::text,
     pg_get_expr(d.adbin,d.adrelid)) from relations r join pg_attribute a on a.attrelid=r.oid
   left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum
   where a.attnum>0 and not a.attisdropped and not (r.relname='preparation_tasks' and a.attname=any(array['topic_id','syllabus_item_id','roadmap_item_id','target_id','timetable_rule_id','rule_revision_id','nominal_date','planned_time','schedule_state','schedule_version','request_key'])) and not (r.relname='preparation_targets' and a.attname=any(array['roadmap_id','request_key']))
 union all
 select 'constraint',r.nspname||'.'||r.relname||'.'||k.conname,pg_get_constraintdef(k.oid)
   from relations r join pg_constraint k on k.conrelid=r.oid where not (r.relname='preparation_tasks' and (k.conname='task_occurrence_identity' or pg_get_constraintdef(k.oid) ~ '\m(topic_id|syllabus_item_id|roadmap_item_id|target_id|timetable_rule_id|rule_revision_id|nominal_date|planned_time|schedule_state|schedule_version|request_key)\M')) and not (r.relname='preparation_targets' and pg_get_constraintdef(k.oid) ~ '\m(roadmap_id|request_key)\M')
 union all
 select 'index',schemaname||'.'||indexname,indexdef from pg_indexes where schemaname in ('public','crow_private') and not (schemaname='public' and tablename=any(array['canonical_topics','syllabuses','syllabus_items','topic_progress','syllabus_item_progress','personal_roadmaps','roadmap_items','timetable_rules','timetable_rule_revisions','task_schedule_events'])) and indexname not in ('task_occurrence_unique','task_request_unique','task_owner_subject_date','target_request_unique','target_owner_date')
 union all
 select 'policy',schemaname||'.'||tablename||'.'||policyname,
   concat_ws('|',cmd,roles::text,qual,with_check,permissive) from pg_policies where schemaname in ('public','crow_private') and not (schemaname='public' and tablename=any(array['canonical_topics','syllabuses','syllabus_items','topic_progress','syllabus_item_progress','personal_roadmaps','roadmap_items','timetable_rules','timetable_rule_revisions','task_schedule_events']))
 union all
 select 'function',n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
   concat_ws('|',pg_get_functiondef(p.oid),p.proacl::text,pg_get_userbyid(p.proowner))
   from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname in ('public','crow_private') and p.prokind in ('f','p') and p.proname not in ('prep_refs','validate_recurrence','recurrence_matches','guard_cancelled_task','validate_syllabus_item','validate_syllabus_scope','guard_mapped_topic','crow_preparation_change','crow_preparation_workspace')
 union all
 select 'trigger',n.nspname||'.'||c.relname||'.'||t.tgname,pg_get_triggerdef(t.oid)
   from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
   where not t.tgisinternal and t.tgname <> 'guard_cancelled_task' and not (n.nspname='public' and c.relname=any(array['canonical_topics','syllabuses','syllabus_items','topic_progress','syllabus_item_progress','personal_roadmaps','roadmap_items','timetable_rules','timetable_rule_revisions','task_schedule_events'])) and (n.nspname in ('public','crow_private') or (n.nspname='auth' and c.relname='users'))
 union all
 select 'event',e.evtname,concat_ws('|',e.evtevent,e.evtenabled,e.evttags::text,
   pg_get_userbyid(e.evtowner),pg_get_functiondef(e.evtfoid)) from pg_event_trigger e
), records as (
 select 'preparation_tasks' name,(to_jsonb(t) - array['topic_id','syllabus_item_id','roadmap_item_id','target_id','timetable_rule_id','rule_revision_id','nominal_date','planned_time','schedule_state','schedule_version','request_key'])::text row_data from public.preparation_tasks t
 union all select 'preparation_targets',(to_jsonb(t) - array['roadmap_id','request_key'])::text from public.preparation_targets t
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
