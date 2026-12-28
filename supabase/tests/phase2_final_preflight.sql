-- Read-only permanent 004 gate. Run against the designated development project.
select jsonb_build_object(
  'database_role',current_user,
  'history',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
  'objects_absent',to_regclass('public.study_sessions') is null
    and to_regclass('public.preparation_diary') is null
    and to_regprocedure('public.crow_study_snapshot()') is null,
  'bucket_absent',not exists(select from storage.buckets where id='crow-study-pdfs'),
  'auth_users',(select count(*) from auth.users),
  'taxonomy',(select jsonb_build_array((select count(*) from public.exams),
    (select count(*) from public.subjects),(select count(*) from public.exam_subjects),
    (select count(*) from public.languages))),
  'event_hash',(select md5(string_agg(e.evtname||'|'||coalesce(concat_ws('|',e.evtevent,e.evtenabled,
    e.evttags::text,pg_get_userbyid(e.evtowner),pg_get_functiondef(e.evtfoid)),''),E'\n' order by e.evtname))
    from pg_event_trigger e),
  'bucket_triggers',(select count(*) from pg_trigger where tgrelid='storage.buckets'::regclass
    and not tgisinternal and tgenabled<>'D')
) as preflight;
