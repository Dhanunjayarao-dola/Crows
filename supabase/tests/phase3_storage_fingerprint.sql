-- Read-only, aggregate fingerprints; no personal data or credentials.
with records as (
  select 'auth' k, jsonb_build_object('id',id,'confirmed',email_confirmed_at,'updated',updated_at) v from auth.users
  union all select 'profiles',to_jsonb(t) from public.profiles t
  union all select 'roles',to_jsonb(t) from public.user_roles t
  union all select 'creators',to_jsonb(t) from public.creator_profiles t
  union all select 'institutes',to_jsonb(t) from public.institutes t
  union all select 'members',to_jsonb(t) from public.institute_members t
  union all select 'invites',to_jsonb(t) from crow_private.invites t
  union all select 'tasks',to_jsonb(t) from public.preparation_tasks t
  union all select 'targets',to_jsonb(t) from public.preparation_targets t
  union all select 'topics',to_jsonb(t) from public.canonical_topics t
  union all select 'progress',to_jsonb(t) from public.topic_progress t
  union all select 'roadmaps',to_jsonb(t) from public.personal_roadmaps t
  union all select 'sessions',to_jsonb(t) from public.study_sessions t
  union all select 'diary',to_jsonb(t) from public.preparation_diary t
  union all select 'documents',to_jsonb(t) from public.study_documents t
  union all select 'exams',to_jsonb(t) from public.exams t
  union all select 'subjects',to_jsonb(t) from public.subjects t
  union all select 'languages',to_jsonb(t) from public.languages t
  union all select 'mappings',to_jsonb(t) from public.exam_subjects t
  union all select 'briefings',to_jsonb(t) from public.daily_briefings t
  union all select 'follows',to_jsonb(t) from public.briefing_follows t
  union all select 'saves',to_jsonb(t) from public.briefing_saves t
  union all select 'reports',to_jsonb(t) from public.briefing_reports t
), hashes as (
  select k,count(*) n,md5(string_agg(md5(v::text),'' order by md5(v::text))) h from records group by k
)
select jsonb_build_object(
  'records',(select jsonb_object_agg(k,jsonb_build_object('count',n,'hash',h)) from hashes),
  'policies',(select md5(string_agg(md5(to_jsonb(p)::text),'' order by schemaname,tablename,policyname))
    from pg_policies p where schemaname in ('public','crow_private','storage') and policyname not like 'crow_briefing_storage_guard'),
  'functions',(select md5(string_agg(md5(p.oid::regprocedure::text||p.prosrc||coalesce(p.proacl::text,'')||
    coalesce(p.proconfig::text,'')),'' order by p.oid::regprocedure::text))
    from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','crow_private')
      and p.proname not in ('crow_briefing_reserve','crow_briefing_complete','crow_briefing_ticket',
        'crow_briefing_storage_usage','crow_briefing_claim','crow_briefing_upload','crow_briefing_uploaded','crow_briefing_media')),
  'history',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
  'bucket',(select jsonb_build_object('public',public,'limit',file_size_limit,'mime',allowed_mime_types)
    from storage.buckets where id='crow-briefings')) as fingerprint;
