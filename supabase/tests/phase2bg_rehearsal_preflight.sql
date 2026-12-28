-- Narrow read-only preflight for the new 004 rollback rehearsal.
select jsonb_build_object(
 'history',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
 'objects_absent',to_regclass('public.study_sessions') is null
   and to_regclass('public.study_manual_entries') is null
   and to_regprocedure('public.crow_study_transition(text,jsonb)') is null,
 'bucket_absent',not exists(select from storage.buckets where id='crow-study-pdfs'),
 'bucket_triggers',coalesce((select jsonb_agg(jsonb_build_object('name',t.tgname,'function',p.proname,
   'definition',pg_get_functiondef(p.oid))) from pg_trigger t join pg_proc p on p.oid=t.tgfoid
   where t.tgrelid='storage.buckets'::regclass and not t.tgisinternal and t.tgenabled<>'D'),'[]'::jsonb),
 'event_hash',(select md5(string_agg(e.evtname||'|'||coalesce(concat_ws('|',e.evtevent,e.evtenabled,
   e.evttags::text,pg_get_userbyid(e.evtowner),pg_get_functiondef(e.evtfoid)),''),
   E'\n' order by e.evtname)) from pg_event_trigger e)
) as preflight;
