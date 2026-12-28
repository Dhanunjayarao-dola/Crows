-- Authorized temporary fixture on the existing development creator account.
-- No Auth user is created or changed. Remove with the guarded cleanup.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
do $$ begin
  if exists(select from public.timetable_rules where request_key='7c450000-0000-4000-8000-000000000001'
    or title='CROW temporary concurrency 7c45') then raise exception 'Fixture collision'; end if;
  if (select count(*) from auth.users)<>2 then raise exception 'Unexpected Auth user count'; end if;
  if not exists(select from public.creator_profiles c join public.profiles p on p.id=c.user_id
    where p.account_status='active') then raise exception 'No active development creator'; end if;
end $$;
select set_config('request.jwt.claim.sub',(select c.user_id::text from public.creator_profiles c
  join public.profiles p on p.id=c.user_id where p.account_status='active' order by c.user_id limit 1),true);
set local role authenticated;
select public.crow_preparation_change('rule_create',jsonb_build_object(
  'examId',exam_id,'subjectId',subject_id,'title','CROW temporary concurrency 7c45',
  'plannedMinutes',20,'requestKey','7c450000-0000-4000-8000-000000000001',
  'recurrence',jsonb_build_object('kind','daily','startDate',(now() at time zone 'Asia/Kolkata')::date+7)))
  from public.exam_subjects order by exam_id,subject_id limit 1;
commit;
