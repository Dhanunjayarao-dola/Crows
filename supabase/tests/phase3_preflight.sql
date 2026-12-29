-- Read-only gate for the designated CROW development project.
select jsonb_build_object(
  'history',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
  'objects_absent',to_regclass('public.daily_briefings') is null
    and to_regclass('crow_private.briefing_upload_attempts') is null
    and to_regprocedure('public.crow_briefings(text,text,text,text,text,boolean,boolean,uuid,text)') is null,
  'auth_users',(select count(*) from auth.users),
  'profiles',(select count(*) from public.profiles),
  'taxonomy',(select jsonb_build_object('exams',(select count(*) from public.exams),
    'subjects',(select count(*) from public.subjects),'languages',(select count(*) from public.languages),
    'mappings',(select count(*) from public.exam_subjects))),
  'preparation',(select jsonb_build_object('tasks',(select count(*) from public.preparation_tasks),
    'targets',(select count(*) from public.preparation_targets),'sessions',(select count(*) from public.study_sessions),
    'documents',(select count(*) from public.study_documents),'topics',(select count(*) from public.canonical_topics))),
  'event_triggers',(select jsonb_agg(jsonb_build_object('name',e.evtname,'enabled',e.evtenabled,
    'owner',pg_get_userbyid(e.evtowner)) order by e.evtname) from pg_event_trigger e),
  'security_fingerprint',(select md5(string_agg(md5(to_jsonb(p)::text),'' order by p.schemaname,p.tablename,p.policyname))
    from pg_policies p where p.schemaname in ('public','crow_private')),
  'checked_at',now()
) as preflight;
