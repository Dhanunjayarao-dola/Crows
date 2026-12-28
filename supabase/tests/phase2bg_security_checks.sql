-- Appended only inside the generated rollback rehearsal. Never run independently.
create temporary table bg_checks(label text primary key) on commit drop;
create temporary table bg_fixture(topic uuid,task uuid,session uuid,document uuid) on commit drop;
grant select,insert on bg_checks to authenticated,anon;
grant select,insert,update on bg_fixture to authenticated;
create function pg_temp.bg_check(ok boolean,label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAILED: %',label; end if;
  insert into pg_temp.bg_checks values(label);
end $$;
create function pg_temp.bg_denied(statement text) returns void language plpgsql as $$
begin
  begin execute statement; raise exception 'Expected denied: %',statement;
  exception when insufficient_privilege then null; end;
  insert into pg_temp.bg_checks values(statement);
end $$;
grant execute on function pg_temp.bg_check(boolean,text),pg_temp.bg_denied(text) to authenticated,anon;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('7c440000-0000-4000-8000-000000000001','crow-bg-a@example.invalid',now(),'{}'),
 ('7c440000-0000-4000-8000-000000000002','crow-bg-b@example.invalid',now(),'{}');
set local role anon;
select pg_temp.bg_denied('select public.crow_study_snapshot()');
select pg_temp.bg_denied('select public.crow_study_transition(''start'',''{}'')');
reset role;
select set_config('request.jwt.claim.sub','7c440000-0000-4000-8000-000000000001',true);
set local role authenticated;
insert into bg_fixture select (public.crow_preparation_change('topic_create',
  jsonb_build_object('subjectId',subject_id,'title','CROW temporary BG topic'))->>'id')::uuid,null,null,
  '7c440000-0000-4000-8000-000000000003'::uuid from public.exam_subjects order by exam_id,subject_id limit 1;
update bg_fixture f set task=(select (public.crow_preparation_change('task_create',jsonb_build_object(
  'examId',x.exam_id,'subjectId',x.subject_id,'topicId',f.topic,'title','CROW temporary BG task',
  'notes','Private BG note','plannedMinutes',20,'date',(now() at time zone 'Asia/Kolkata')::date,
  'requestKey','7c440000-0000-4000-8000-000000000004'))->>'id')::uuid
  from public.exam_subjects x join public.canonical_topics t on t.subject_id=x.subject_id
  where t.id=f.topic order by x.exam_id limit 1);
select public.crow_study_change('document',jsonb_build_object('documentId',document,
  'title','CROW temporary BG PDF','byteSize',100)) from bg_fixture;
update bg_fixture f set session=(select (public.crow_study_transition('start',jsonb_build_object(
  'subjectId',t.subject_id,'topicId',f.topic,'taskId',f.task,'documentId',f.document))->>'id')::uuid
  from public.canonical_topics t where t.id=f.topic);
select pg_temp.bg_check((select count(*)=1 from public.study_sessions where id=session),
  'running session visible to owner') from bg_fixture;
select pg_temp.bg_denied('insert into public.study_sessions(user_id,subject_id,state) values(auth.uid(),gen_random_uuid(),''running'')');
select public.crow_study_transition('pause',jsonb_build_object('sessionId',session,'version',1)) from bg_fixture;
select public.crow_study_transition('resume',jsonb_build_object('sessionId',session,'version',2)) from bg_fixture;
select public.crow_study_transition('save',jsonb_build_object('sessionId',session,'version',3)) from bg_fixture;
select pg_temp.bg_check((select count(*)=2 and count(ended_at)=2 from public.study_intervals
  where session_id=session),'pause and resume intervals') from bg_fixture;
select public.crow_study_change('diary',jsonb_build_object('day',(now() at time zone 'Asia/Kolkata')::date,'note','Private BG diary'));
select public.crow_study_change('manual',jsonb_build_object('id','7c440000-0000-4000-8000-000000000005',
  'subjectId',t.subject_id,'day',(now() at time zone 'Asia/Kolkata')::date,'minutes',10))
  from bg_fixture f join public.canonical_topics t on t.id=f.topic;
select pg_temp.bg_check((public.crow_study_metrics()->'duration'->>'seconds')::numeric>=600,'manual duration in metrics');
select public.crow_activate_creator('{"displayHandle":"crow-bg-7c44-a","bio":"Temporary fixture",
  "preparationMode":"public","expertiseSubjects":[],"teachingLanguages":[],"preparationInterests":[]}');
reset role;
insert into public.preparation_tasks(id,user_id,exam_slug,subject_slug,title,task_date,is_public)
  select '7c440000-0000-4000-8000-000000000006',user_id,exam_slug,subject_slug,
    'CROW temporary legacy task',task_date,true from public.preparation_tasks where id=(select task from bg_fixture);
set local role authenticated;
select pg_temp.bg_check((select count(*)=0 from public.crow_shared_tasks('crow-bg-7c44-a')),
  'legacy public flag without consent is not exposed');
select public.crow_study_change('share',jsonb_build_object('enabled',true,'duration',true,'progress',true,
  'streaks',true,'tasks',jsonb_build_array(task),'topics',jsonb_build_array(topic),
  'days',jsonb_build_array((now() at time zone 'Asia/Kolkata')::date))) from bg_fixture;
select pg_temp.bg_check((select count(*)=1 from public.crow_shared_tasks('crow-bg-7c44-a')),
  'legacy endpoint requires selected task consent');
select pg_temp.bg_check(public.crow_storage_owner('7c440000-0000-4000-8000-000000000001/7c440000-0000-4000-8000-000000000003.pdf'),
  'owner storage path allowed');
reset role;
select set_config('request.jwt.claim.sub','7c440000-0000-4000-8000-000000000002',true);
set local role authenticated;
select pg_temp.bg_check(not exists(select from public.study_sessions),'cross-account sessions hidden');
select pg_temp.bg_check(not exists(select from public.preparation_diary),'cross-account diary hidden');
select pg_temp.bg_check(not exists(select from public.study_documents),'cross-account documents hidden');
select pg_temp.bg_check(not public.crow_storage_owner('7c440000-0000-4000-8000-000000000001/7c440000-0000-4000-8000-000000000003.pdf'),
  'cross-account storage path denied');
select pg_temp.bg_check(public.crow_shared_preparation('crow-bg-7c44-a') is not null,'opt-in projection visible');
select pg_temp.bg_check(position('Private BG' in public.crow_shared_preparation('crow-bg-7c44-a')::text)=0,
  'private notes excluded');
select pg_temp.bg_check(not (public.crow_shared_preparation('crow-bg-7c44-a') ? 'documents'),'documents excluded');
reset role;
select set_config('request.jwt.claim.sub','7c440000-0000-4000-8000-000000000001',true);
set local role authenticated;
update public.creator_profiles set preparation_mode='private' where user_id=auth.uid();
reset role;
select set_config('request.jwt.claim.sub','7c440000-0000-4000-8000-000000000002',true);
set local role authenticated;
select pg_temp.bg_check(public.crow_shared_preparation('crow-bg-7c44-a') is null,'private mode revokes projection');
select pg_temp.bg_check((select count(*)=0 from public.crow_shared_tasks('crow-bg-7c44-a')),
  'private mode revokes legacy projection');
reset role;
select jsonb_build_object('passed',count(*),'checks',jsonb_agg(label order by label)) as results from bg_checks;
