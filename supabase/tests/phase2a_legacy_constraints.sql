-- Read-only verification of 003 references and triggers on pre-existing tables.
select jsonb_build_object(
 'constraints',(select jsonb_agg(jsonb_build_object('table',c.relname,'name',k.conname,
 'validated',k.convalidated,'definition',pg_get_constraintdef(k.oid)) order by c.relname,k.conname)
 from pg_constraint k join pg_class c on c.oid=k.conrelid
 where c.oid in ('public.preparation_tasks'::regclass,'public.preparation_targets'::regclass)
 and pg_get_constraintdef(k.oid) ~ '(topic_id|syllabus_item_id|roadmap_item_id|target_id|timetable_rule_id|rule_revision_id|nominal_date|schedule_state|schedule_version|roadmap_id)'),
 'guard_trigger',(select pg_get_triggerdef(t.oid) from pg_trigger t
 where t.tgrelid='public.preparation_tasks'::regclass and t.tgname='guard_cancelled_task' and t.tgenabled='O')
) as verification;
