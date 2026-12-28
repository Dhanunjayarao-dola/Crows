-- Independent read-only verification after the rehearsal transaction ends.
select jsonb_build_object(
  'checked_at',now(),
  'fixture_users',(select count(*) from auth.users where id in
    ('7c420000-0000-4000-8000-000000000001','7c420000-0000-4000-8000-000000000002')
    or email in ('crow-2a-1@example.invalid','crow-2a-2@example.invalid')),
  'fixture_creators',(select count(*) from public.creator_profiles where display_handle='crow-2a-7c42-a'),
  'fixture_institutes',(select count(*) from public.institutes where slug in ('crow-2a-7c42-a','crow-2a-7c42-b')),
  'phase2a_objects_absent',not exists(
    select from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname in ('canonical_topics','syllabuses','syllabus_items',
      'topic_progress','syllabus_item_progress','personal_roadmaps','roadmap_items',
      'timetable_rules','timetable_rule_revisions','task_schedule_events'))
    and to_regprocedure('public.crow_preparation_change(text,jsonb)') is null
    and to_regprocedure('public.crow_preparation_workspace(date,date)') is null
    and not exists(select from information_schema.columns where table_schema='public'
      and table_name='preparation_tasks' and column_name='nominal_date')
) as verification;
