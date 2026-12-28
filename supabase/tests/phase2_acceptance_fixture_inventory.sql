-- Read-only inventory of the single-account run. No personal data is returned.
with p as (select 'CROW-P2-08e2a249-d736-43c1-9f72-abbd607d1fb6'::text m),
topics as (select t.* from public.canonical_topics t,p where t.title=p.m||' topic'),
tasks as (select t.* from public.preparation_tasks t,p where t.title in (p.m||' task',p.m||' rule')),
rules as (select r.* from public.timetable_rules r,p where r.title=p.m||' rule'),
maps as (select r.* from public.personal_roadmaps r,p where r.title=p.m||' roadmap'),
targets as (select t.* from public.preparation_targets t,p where t.title=p.m||' target')
select jsonb_build_object(
 'topics',(select count(*) from topics),'tasks',(select count(*) from tasks),
 'rules',(select count(*) from rules),'roadmaps',(select count(*) from maps),'targets',(select count(*) from targets),
 'sessions',(select count(*) from public.study_sessions where topic_id in(select id from topics)),
 'intervals',(select count(*) from public.study_intervals where session_id in
   (select id from public.study_sessions where topic_id in(select id from topics))),
 'events',(select count(*) from public.task_schedule_events where task_id in(select id from tasks)),
 'revisions',(select count(*) from public.timetable_rule_revisions where rule_id in(select id from rules)),
 'roadmap_items',(select count(*) from public.roadmap_items where roadmap_id in(select id from maps)),
 'topic_progress',(select count(*) from public.topic_progress where topic_id in(select id from topics)),
 'share_settings',(select count(*) from public.preparation_share_settings where user_id in(select owner_id from topics)),
 'share_tasks',(select count(*) from public.preparation_share_tasks where task_id in(select id from tasks)),
 'share_topics',(select count(*) from public.preparation_share_topics where topic_id in(select id from topics)),
 'documents',(select count(*) from public.study_documents d,p where d.title=p.m||' PDF'),
 'storage_objects',(select count(*) from storage.objects o where bucket_id='crow-study-pdfs'
   and name in(select object_key from public.study_documents d,p where d.title=p.m||' PDF')),
 'creator_modes',(select jsonb_agg(c.preparation_mode) from public.creator_profiles c
   where c.user_id in(select owner_id from topics))
) as inventory;
