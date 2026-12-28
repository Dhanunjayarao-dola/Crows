-- Read-only column inventory for the reviewed 003 objects.
select jsonb_agg(jsonb_build_object('table',c.relname,'column',a.attname,
  'type',format_type(a.atttypid,a.atttypmod),'not_null',a.attnotnull,
  'default',pg_get_expr(d.adbin,d.adrelid)) order by c.relname,a.attnum) as columns
from pg_class c join pg_namespace n on n.oid=c.relnamespace
join pg_attribute a on a.attrelid=c.oid
left join pg_attrdef d on d.adrelid=c.oid and d.adnum=a.attnum
where n.nspname='public' and a.attnum>0 and not a.attisdropped and
 (c.relname in ('canonical_topics','syllabuses','syllabus_items','topic_progress','syllabus_item_progress',
 'personal_roadmaps','roadmap_items','timetable_rules','timetable_rule_revisions','task_schedule_events')
 or (c.relname='preparation_tasks' and a.attname in ('topic_id','syllabus_item_id','roadmap_item_id',
 'target_id','timetable_rule_id','rule_revision_id','nominal_date','planned_time','schedule_state',
 'schedule_version','request_key'))
 or (c.relname='preparation_targets' and a.attname in ('roadmap_id','request_key')));
