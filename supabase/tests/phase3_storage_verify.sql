-- Read-only verification after applying 006.
select jsonb_build_object(
  'history',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
  'bucket_private',(select not public and file_size_limit=104857600 from storage.buckets where id='crow-briefings'),
  'guard',(select count(*)=1 from pg_policies where schemaname='storage' and tablename='objects'
    and policyname='crow_briefing_storage_guard' and permissive='RESTRICTIVE'),
  'private_rls',(select count(*)=3 and bool_and(c.relrowsecurity) from pg_class c
    join pg_namespace n on n.oid=c.relnamespace where n.nspname='crow_private'
    and c.relname in ('briefing_limits','briefing_reservations','briefing_playback_limits')),
  'old_upload_denied',not has_function_privilege('authenticated','public.crow_briefing_upload(uuid)','execute'),
  'old_complete_denied',not has_function_privilege('authenticated','public.crow_briefing_uploaded(uuid)','execute'),
  'anon_reserve_denied',not has_function_privilege('anon','public.crow_briefing_reserve(uuid,bigint,text)','execute'),
  'usage_service_only',has_function_privilege('service_role','public.crow_briefing_storage_usage()','execute')
    and not has_function_privilege('authenticated','public.crow_briefing_storage_usage()','execute'),
  'taxonomy',(select count(*) from public.exams)+(select count(*) from public.subjects)
    +(select count(*) from public.languages)+(select count(*) from public.exam_subjects),
  'auth_users',(select count(*) from auth.users),
  'briefings',(select count(*) from public.daily_briefings),
  'reservations',(select count(*) from crow_private.briefing_reservations)
) as verification;
