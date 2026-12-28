-- Run in the confirmed CROW development project's SQL Editor as postgres.
-- Read-only. Save the aggregate result privately before and after rehearsal.
begin read only;
select now() as checked_at,
  current_user as database_role,
  to_regclass('supabase_migrations.schema_migrations') is not null as history_exists,
  to_regclass('public.canonical_topics') is null as phase2a_absent,
  (select count(*) from auth.users) as auth_users,
  (select count(*) from public.profiles) as profiles,
  (select count(*) from public.preparation_tasks) as tasks,
  (select coalesce(sum(recorded_minutes),0) from public.preparation_tasks) as recorded_minutes,
  (select count(*) from public.preparation_targets) as targets,
  (select count(*) from public.institutes) as institutes,
  (select count(*) from public.institute_members) as memberships,
  (select count(*) from crow_private.invites) as invitations,
  (select count(*) from public.exams) as exams,
  (select count(*) from public.subjects) as subjects,
  (select count(*) from public.exam_subjects) as exam_subject_pairs,
  (select count(*) from public.languages) as languages,
  (select md5(coalesce(string_agg(
    concat_ws('|',schemaname,tablename,policyname,cmd,roles::text,qual,with_check),
    E'\n' order by schemaname,tablename,policyname),''))
    from pg_policies where schemaname in ('public','crow_private')) as policy_fingerprint,
  (select jsonb_agg(jsonb_build_object('name',evtname,'enabled',evtenabled,
    'owner',pg_get_userbyid(evtowner)) order by evtname) from pg_event_trigger) as event_triggers;
select version from supabase_migrations.schema_migrations order by version;
rollback;
