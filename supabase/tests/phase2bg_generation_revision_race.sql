-- Run in two independent connections with a short stagger.
begin;
set local lock_timeout='10s';
set local statement_timeout='20s';
select set_config('request.jwt.claim.sub',(select user_id::text from public.timetable_rules
  where request_key='7c450000-0000-4000-8000-000000000001' and title='CROW temporary concurrency 7c45'),true);
set local role authenticated;
create temporary table bg_result(value jsonb, started timestamptz) on commit drop;
insert into bg_result values(null,clock_timestamp());
update bg_result set value=(select public.crow_preparation_change('schedule_generate',jsonb_build_object(
  'ruleId',id,'startDate',(now() at time zone 'Asia/Kolkata')::date+30,
  'endDate',(now() at time zone 'Asia/Kolkata')::date+30))
  from public.timetable_rules where request_key='7c450000-0000-4000-8000-000000000001');
-- Hold inserted occurrence locks so the second connection must overlap.
select pg_sleep(3);
select jsonb_build_object('result',value,'started',started,'finished',clock_timestamp()) as result from bg_result;
commit;
