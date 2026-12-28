-- Delete only the exact fixture created by phase2bg_concurrency_setup.sql.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
do $$
declare rule uuid; owner_id uuid;
begin
  select id,user_id into strict rule,owner_id from public.timetable_rules
    where request_key='7c450000-0000-4000-8000-000000000001' and title='CROW temporary concurrency 7c45';
  if exists(select from public.preparation_tasks where timetable_rule_id=rule
    and (user_id<>owner_id or title<>'CROW temporary concurrency 7c45'))
    or exists(select from public.task_schedule_events e join public.preparation_tasks t on t.id=e.task_id
      where t.timetable_rule_id=rule and e.user_id<>owner_id) then raise exception 'Unexpected fixture ownership'; end if;
  delete from public.task_schedule_events where task_id in
    (select id from public.preparation_tasks where timetable_rule_id=rule) and user_id=owner_id;
  delete from public.preparation_tasks where timetable_rule_id=rule and user_id=owner_id;
  delete from public.timetable_rule_revisions where rule_id=rule;
  delete from public.timetable_rules where id=rule and user_id=owner_id;
end $$;
commit;
