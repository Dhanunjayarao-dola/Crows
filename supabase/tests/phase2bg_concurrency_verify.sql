select jsonb_build_object('rules',count(distinct r.id),
 'occurrences',count(distinct t.id),'distinct_dates',count(distinct t.nominal_date),
 'revisions',count(distinct v.id),'events',(select count(*) from public.task_schedule_events e
   join public.preparation_tasks p on p.id=e.task_id join public.timetable_rules x on x.id=p.timetable_rule_id
   where x.request_key='7c450000-0000-4000-8000-000000000001')) as result
from public.timetable_rules r left join public.preparation_tasks t on t.timetable_rule_id=r.id
left join public.timetable_rule_revisions v on v.rule_id=r.id
where r.request_key='7c450000-0000-4000-8000-000000000001' and r.title='CROW temporary concurrency 7c45';
