-- Emergency recovery reference only. NOT part of migration execution.
-- Ends in ROLLBACK intentionally. Any permanent recovery requires separate approval
-- and review of current data and dependencies. Do not run on an active application.
begin;
set local lock_timeout='2s';
set local statement_timeout='60s';
do $$
declare t text; occupied boolean;
begin
  foreach t in array array['canonical_topics','syllabuses','syllabus_items','topic_progress',
    'syllabus_item_progress','personal_roadmaps','roadmap_items','timetable_rules',
    'timetable_rule_revisions','task_schedule_events'] loop
    execute format('select exists(select from public.%I)',t) into occupied;
    if occupied then raise exception 'Stop: new data exists in %',t; end if;
  end loop;
  if exists(select from public.preparation_tasks where topic_id is not null
    or syllabus_item_id is not null or roadmap_item_id is not null or target_id is not null
    or timetable_rule_id is not null or rule_revision_id is not null or nominal_date is not null
    or planned_time is not null or schedule_state <> 'active' or schedule_version <> 1
    or request_key is not null)
    or exists(select from public.preparation_targets where roadmap_id is not null or request_key is not null) then
    raise exception 'Stop: Phase 2A data exists on legacy tables'; end if;
end $$;
drop function public.crow_preparation_change(text,jsonb),public.crow_preparation_workspace(date,date);
drop trigger guard_cancelled_task on public.preparation_tasks;
alter table public.preparation_tasks drop column topic_id,drop column syllabus_item_id,
  drop column roadmap_item_id,drop column target_id,drop column timetable_rule_id,
  drop column rule_revision_id,drop column nominal_date,drop column planned_time,
  drop column schedule_state,drop column schedule_version,drop column request_key;
alter table public.preparation_targets drop column roadmap_id,drop column request_key;
drop index public.task_owner_subject_date,public.target_owner_date;
drop table public.task_schedule_events,public.timetable_rule_revisions,public.timetable_rules,
  public.roadmap_items,public.personal_roadmaps,public.syllabus_item_progress,public.topic_progress,
  public.syllabus_items,public.syllabuses,public.canonical_topics;
drop function crow_private.prep_refs(uuid,uuid,uuid,uuid,uuid,uuid,uuid),
  crow_private.validate_recurrence(jsonb),crow_private.recurrence_matches(jsonb,date),
  crow_private.guard_cancelled_task(),crow_private.validate_syllabus_item(),
  crow_private.validate_syllabus_scope(),crow_private.guard_mapped_topic();
rollback;
