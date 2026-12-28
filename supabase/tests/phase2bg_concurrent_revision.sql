-- Run in two independent connections with a short stagger.
begin;
set local lock_timeout='10s';
set local statement_timeout='20s';
select set_config('request.jwt.claim.sub',(select user_id::text from public.timetable_rules
  where request_key='7c450000-0000-4000-8000-000000000001' and title='CROW temporary concurrency 7c45'),true);
set local role authenticated;
create temporary table bg_result(value text, started timestamptz) on commit drop;
do $$
declare rule uuid; d date := (now() at time zone 'Asia/Kolkata')::date+20; t timestamptz := clock_timestamp();
begin
  select id into strict rule from public.timetable_rules where request_key='7c450000-0000-4000-8000-000000000001';
  begin
    perform public.crow_preparation_change('rule_revise',jsonb_build_object('ruleId',rule,
      'effectiveDate',d,'plannedMinutes',30,'recurrence',jsonb_build_object('kind','daily','startDate',d)));
    insert into bg_result values('applied',t);
  exception when unique_violation then insert into bg_result values('23505',t);
  end;
end $$;
select pg_sleep(3);
select jsonb_build_object('result',value,'started',started,'finished',clock_timestamp()) as result from bg_result;
commit;
