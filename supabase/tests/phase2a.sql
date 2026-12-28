-- Run the complete file only on an authorized, empty, isolated Supabase database
-- with 001–003 applied and taxonomy seeded. Never run against an occupied project.
-- Review external hooks before execution. These fixtures never call Auth HTTP APIs.
begin;
set local lock_timeout='2s';
set local statement_timeout='20s';
do $$
begin
  if current_user <> 'postgres' or auth.uid() is not null
    or exists(select from auth.users) or exists(select from public.profiles)
    or exists(select from public.canonical_topics) or exists(select from public.syllabuses)
    or exists(select from public.institutes) or exists(select from crow_private.invites) then
    raise exception 'Stop: requires an empty isolated database and clean postgres session';
  end if;
  if exists(select from pg_trigger t join pg_class c on c.oid=t.tgrelid
    join pg_namespace n on n.oid=c.relnamespace
    where not t.tgisinternal and (c.oid='auth.users'::regclass or n.nspname in ('public','crow_private'))
      and t.tgfoid not in ('public.handle_new_auth_user()'::regprocedure,
        'public.handle_updated_at()'::regprocedure,'crow_private.check_share()'::regprocedure,
        'crow_private.guard_cancelled_task()'::regprocedure,
        'crow_private.validate_syllabus_item()'::regprocedure,
        'crow_private.validate_syllabus_scope()'::regprocedure,
        'crow_private.guard_mapped_topic()'::regprocedure)) then
    raise exception 'Stop: review unexpected triggers before running fixtures';
  end if;
end $$;
create function pg_temp.check_true(ok boolean, message text) returns void
language plpgsql as $$ begin
  if ok is not true then raise exception 'FAILED: %',message; end if;
end $$;
create function pg_temp.denied(statement text) returns void
language plpgsql as $$ begin
  execute statement;
  raise exception 'Expected permission denied';
exception when insufficient_privilege then null;
end $$;
grant execute on function pg_temp.check_true(boolean,text),pg_temp.denied(text) to anon,authenticated;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('7c420000-0000-4000-8000-000000000001','crow-2a-1@example.invalid',now(),'{}'),
 ('7c420000-0000-4000-8000-000000000002','crow-2a-2@example.invalid',now(),'{}');
-- Select a real taxonomy pair without inventing a verified syllabus.
create temporary table fixture as
  select exam_id,subject_id from public.exam_subjects order by exam_id,subject_id limit 1;
alter table fixture add column private_topic uuid, add column private_roadmap uuid, add column private_target uuid,
  add column academy_a uuid, add column academy_b uuid;
grant select,update on fixture to authenticated;
select pg_temp.check_true((select count(*)=1 from fixture),'taxonomy pair exists');
-- Synthetic catalog content exists only in this isolated rollback transaction.
insert into public.canonical_topics(id,subject_id,canonical_key,title,provenance,source_reference,reviewed_at)
  select '7c420000-0000-4000-8000-000000000020',subject_id,'isolated-fixture','Isolated fixture',
    'verified','isolated test fixture only',now() from fixture;
insert into public.syllabuses(id,exam_id,subject_id,version,source_reference,review_status,is_active)
  select '7c420000-0000-4000-8000-000000000021',exam_id,subject_id,'isolated-test',
    'isolated test fixture only','verified',true from fixture;
insert into public.syllabus_items(id,syllabus_id,topic_id,required_depth)
  values ('7c420000-0000-4000-8000-000000000022','7c420000-0000-4000-8000-000000000021',
    '7c420000-0000-4000-8000-000000000020','Isolated depth');
do $$
begin
  begin
    update public.canonical_topics set provenance='development' where id='7c420000-0000-4000-8000-000000000020';
    raise exception 'Expected mapped topic identity protection';
  exception when check_violation then null; end;
end $$;
set local role anon;
select pg_temp.denied('select * from public.canonical_topics');
select pg_temp.denied($q$select public.crow_preparation_change('topic_create','{}')$q$);
reset role;
select set_config('request.jwt.claim.sub','7c420000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.crow_preparation_change('topic_create',jsonb_build_object(
  'title','Private fixture','subjectId',subject_id)) from fixture;
select pg_temp.check_true((select count(*)=1 from public.canonical_topics where owner_id=auth.uid()),'owner sees private topic');
update fixture set private_topic=(select id from public.canonical_topics where owner_id=auth.uid());
select pg_temp.denied('insert into public.topic_progress(user_id,topic_id,state) select auth.uid(),id,''studied'' from public.canonical_topics');
select pg_temp.denied($q$insert into public.syllabuses(exam_id,subject_id,version,source_reference,review_status)
  select exam_id,subject_id,'unauthorized','test','verified' from fixture$q$);
select public.crow_preparation_change('topic_progress',
  '{"topicId":"7c420000-0000-4000-8000-000000000020","state":"studied"}');
select pg_temp.check_true(not exists(select from public.syllabus_item_progress),'foundation does not imply exam depth');
select public.crow_preparation_change('item_progress',
  '{"syllabusItemId":"7c420000-0000-4000-8000-000000000022","state":"practiced"}');
select pg_temp.check_true((select state='studied' from public.topic_progress),'foundation unchanged by depth');
select public.crow_preparation_change('roadmap_create',jsonb_build_object(
  'title','Private roadmap','examId',exam_id,'startDate','2026-01-01',
  'requestKey','7c420000-0000-4000-8000-000000000030')) from fixture;
select public.crow_preparation_change('target_create',jsonb_build_object(
  'title','Private milestone','examId',exam_id,'subjectId',subject_id,'date','2026-01-30',
  'targetType','milestone','requestKey','7c420000-0000-4000-8000-000000000031')) from fixture;
select public.crow_preparation_change('roadmap_item',jsonb_build_object(
  'roadmapId',(select id from public.personal_roadmaps),'targetId',(select id from public.preparation_targets),
  'requestKey','7c420000-0000-4000-8000-000000000032'));
update fixture set private_roadmap=(select id from public.personal_roadmaps),
  private_target=(select id from public.preparation_targets);
select public.crow_preparation_change('rule_create',jsonb_build_object(
  'title','Daily fixture','examId',exam_id,'subjectId',subject_id,
  'requestKey','7c420000-0000-4000-8000-000000000010',
  'plannedMinutes',30,'localTime','09:30',
  'recurrence',jsonb_build_object('kind','daily','startDate','2026-01-01'))) from fixture;
select pg_temp.check_true((public.crow_preparation_change('schedule_generate',jsonb_build_object(
  'ruleId',(select id from public.timetable_rules),'startDate','2026-01-01','endDate','2026-01-02'))->>'created')::integer=2,'generate');
select pg_temp.check_true((public.crow_preparation_change('schedule_generate',jsonb_build_object(
  'ruleId',(select id from public.timetable_rules),'startDate','2026-01-01','endDate','2026-01-02'))->>'created')::integer=0,'idempotent generation');
select pg_temp.check_true((select count(*)=2 from public.preparation_tasks where planned_time='09:30'),'planned time retained');
select public.crow_preparation_change('task_move',jsonb_build_object(
  'taskId',(select id from public.preparation_tasks where nominal_date='2026-01-01'),
  'date','2026-01-03','version',1,'requestKey','7c420000-0000-4000-8000-000000000011'));
select pg_temp.check_true(exists(select from public.task_schedule_events
  where kind='moved' and old_date='2026-01-01' and new_date='2026-01-03'),'move history');
select pg_temp.denied($q$update public.preparation_tasks set is_public=true where nominal_date='2026-01-01'$q$);
update public.preparation_tasks set status='completed' where nominal_date='2026-01-02';
select public.crow_preparation_change('task_cancel',jsonb_build_object(
  'taskId',(select id from public.preparation_tasks where nominal_date='2026-01-01'),
  'version',2,'requestKey','7c420000-0000-4000-8000-000000000033'));
select pg_temp.check_true((select status='completed' from public.preparation_tasks where nominal_date='2026-01-02'),
  'completed occurrence survives cancellation');
select pg_temp.check_true((public.crow_preparation_change('schedule_generate',jsonb_build_object(
  'ruleId',(select id from public.timetable_rules),'startDate','2026-01-01','endDate','2026-01-02'))->>'created')::integer=0,
  'cancelled and completed identities retained');
select public.crow_activate_creator('{"displayHandle":"crow-2a-7c42-a","bio":"Isolated fixture",
  "preparationMode":"public","expertiseSubjects":[],"teachingLanguages":[],"preparationInterests":[]}');
select pg_temp.check_true(exists(select from public.user_roles where role_code='individual_creator'),'creator activation');
select pg_temp.check_true(not exists(select from public.crow_shared_tasks('crow-2a-7c42-a')),'new tasks not public');
update fixture set academy_a=(public.crow_create_institute(
  '{"name":"Isolated A","slug":"crow-2a-7c42-a","officialEmail":"a@example.invalid"}')->>'id')::uuid;
select pg_temp.check_true((public.crow_dashboard(academy_a)->>'can_manage_institute')::boolean,'administrator bootstrap') from fixture;
reset role;
select set_config('request.jwt.claim.sub','7c420000-0000-4000-8000-000000000002',true);
set local role authenticated;
select pg_temp.check_true(not exists(select from public.canonical_topics where owner_id is not null),'other owner cannot read private topics');
select pg_temp.check_true(not exists(select from public.timetable_rules),'other owner cannot read rules');
select pg_temp.check_true(not exists(select from public.preparation_tasks),'other owner cannot read tasks');
select pg_temp.check_true(not exists(select from public.personal_roadmaps),'other owner cannot read roadmaps');
select pg_temp.check_true(not exists(select from public.preparation_targets),'other owner cannot read targets');
select pg_temp.denied($q$select public.crow_preparation_change('topic_progress',
  jsonb_build_object('topicId',private_topic,'state','revised')) from fixture$q$);
select pg_temp.denied($q$select public.crow_preparation_change('roadmap_item',
  jsonb_build_object('roadmapId',private_roadmap,'targetId',private_target,
    'requestKey','7c420000-0000-4000-8000-000000000035')) from fixture$q$);
select pg_temp.denied($q$select public.crow_preparation_change('task_create',
  jsonb_build_object('examId',exam_id,'subjectId',subject_id,'targetId',private_target,
    'title','Unauthorized','plannedMinutes',30,'date','2026-01-01',
    'requestKey','7c420000-0000-4000-8000-000000000036')) from fixture$q$);
select pg_temp.denied($q$select public.crow_preparation_change('roadmap_item',
  '{"roadmapId":"7c420000-0000-4000-8000-000000000099","requestKey":"7c420000-0000-4000-8000-000000000034"}')$q$);
update fixture set academy_b=(public.crow_create_institute(
  '{"name":"Isolated B","slug":"crow-2a-7c42-b","officialEmail":"b@example.invalid"}')->>'id')::uuid;
select pg_temp.denied('select public.crow_dashboard(academy_a) from fixture');
select pg_temp.denied($q$select public.crow_invite(academy_a,'{"email":"x@example.invalid"}') from fixture$q$);
select pg_temp.check_true((public.crow_dashboard(academy_b)->>'can_manage_institute')::boolean,'second administrator scope') from fixture;
reset role;
update public.profiles set account_status='suspended' where id='7c420000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.denied($q$select public.crow_preparation_workspace('2026-01-01','2026-01-02')$q$);
reset role;
rollback;
