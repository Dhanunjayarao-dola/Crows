-- Read-only structural acceptance after 003. No fixture writes.
with expected_tables(name) as (values ('canonical_topics'),('syllabuses'),('syllabus_items'),
 ('topic_progress'),('syllabus_item_progress'),('personal_roadmaps'),('roadmap_items'),
 ('timetable_rules'),('timetable_rule_revisions'),('task_schedule_events')),
 tables as (
 select e.name,c.oid,c.relrowsecurity,c.relforcerowsecurity from expected_tables e
 left join pg_namespace n on n.nspname='public'
 left join pg_class c on c.relnamespace=n.oid and c.relname=e.name and c.relkind='r'
 ), policies as (
 select tablename,policyname,cmd,roles,qual,with_check from pg_policies
 where schemaname='public' and tablename in (select name from expected_tables)
 ), funcs as (
 select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) args,
 has_function_privilege('anon',p.oid,'EXECUTE') anon_execute,
 has_function_privilege('authenticated',p.oid,'EXECUTE') authenticated_execute
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname='public' and p.proname in ('crow_preparation_change','crow_preparation_workspace'))
 or (n.nspname='crow_private' and p.proname in ('prep_refs','validate_recurrence',
 'recurrence_matches','guard_cancelled_task','validate_syllabus_item','validate_syllabus_scope','guard_mapped_topic'))
 )
select jsonb_build_object('checked_at',now(),
 'tables',(select jsonb_agg(jsonb_build_object('name',name,'exists',oid is not null,
 'rls',relrowsecurity,'anon_select',has_table_privilege('anon',oid,'SELECT'),
 'authenticated_write',has_table_privilege('authenticated',oid,'INSERT,UPDATE,DELETE,TRUNCATE'),
 'authenticated_select',has_table_privilege('authenticated',oid,'SELECT')) order by name) from tables),
 'policies',(select jsonb_agg(to_jsonb(p) order by tablename,policyname) from policies p),
 'functions',(select jsonb_agg(to_jsonb(f) order by nspname,proname) from funcs f),
 'constraints',(select jsonb_agg(jsonb_build_object('table',c.relname,'name',k.conname,
 'validated',k.convalidated,'definition',pg_get_constraintdef(k.oid)) order by c.relname,k.conname)
 from pg_constraint k join pg_class c on c.oid=k.conrelid where c.oid in (select oid from tables)
 or (c.relnamespace='public'::regnamespace and k.conname='task_occurrence_identity')),
 'indexes',(select jsonb_agg(jsonb_build_object('name',indexname,'definition',indexdef) order by indexname)
 from pg_indexes where schemaname='public' and (tablename in (select name from expected_tables)
 or indexname in ('task_occurrence_unique','task_request_unique','task_owner_subject_date',
 'target_request_unique','target_owner_date'))),
 'new_record_counts',jsonb_build_object(
 'canonical_topics',(select count(*) from public.canonical_topics),
 'syllabuses',(select count(*) from public.syllabuses),
 'syllabus_items',(select count(*) from public.syllabus_items),
 'topic_progress',(select count(*) from public.topic_progress),
 'syllabus_item_progress',(select count(*) from public.syllabus_item_progress),
 'personal_roadmaps',(select count(*) from public.personal_roadmaps),
 'roadmap_items',(select count(*) from public.roadmap_items),
 'timetable_rules',(select count(*) from public.timetable_rules),
 'timetable_rule_revisions',(select count(*) from public.timetable_rule_revisions),
 'task_schedule_events',(select count(*) from public.task_schedule_events)),
 'public_shared_new_tasks',(select count(*) from public.preparation_tasks
 where is_public and (request_key is not null or timetable_rule_id is not null))) as structure;
