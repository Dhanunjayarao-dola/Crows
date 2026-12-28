-- Single read-only statement for CLI db query --read-only. Returns no personal data.
with expected(table_name,column_name,data_type) as (values
 ('profiles','id','uuid'),('profiles','account_status','text'),
 ('exams','id','uuid'),('exams','slug','text'),('exams','is_active','boolean'),
 ('subjects','id','uuid'),('subjects','slug','text'),('subjects','is_active','boolean'),
 ('exam_subjects','exam_id','uuid'),('exam_subjects','subject_id','uuid'),
 ('preparation_tasks','id','uuid'),('preparation_tasks','user_id','uuid'),
 ('preparation_tasks','exam_slug','text'),('preparation_tasks','subject_slug','text'),
 ('preparation_tasks','title','text'),('preparation_tasks','notes','text'),
 ('preparation_tasks','planned_minutes','integer'),('preparation_tasks','recorded_minutes','integer'),
 ('preparation_tasks','status','text'),('preparation_tasks','task_date','date'),
 ('preparation_tasks','is_public','boolean'),('preparation_tasks','created_at','timestamp with time zone'),
 ('preparation_tasks','updated_at','timestamp with time zone'),
 ('preparation_targets','id','uuid'),('preparation_targets','user_id','uuid'),
 ('preparation_targets','exam_slug','text'),('preparation_targets','subject_slug','text'),
 ('preparation_targets','target_date','date'),('preparation_targets','target_type','text')
), missing as (
 select e.* from expected e left join information_schema.columns c
 on c.table_schema='public' and c.table_name=e.table_name and c.column_name=e.column_name
 where c.column_name is null or c.data_type<>e.data_type
)
select jsonb_build_object(
 'checked_at',now(),
 'role',current_user,
 'missing_or_mismatched_columns',coalesce((select jsonb_agg(to_jsonb(m)) from missing m),'[]'::jsonb),
 'phase2a_absent',to_regclass('public.canonical_topics') is null
   and to_regclass('public.syllabuses') is null and to_regprocedure('public.crow_preparation_change(text,jsonb)') is null,
 'actor_exists',to_regprocedure('crow_private.actor()') is not null,
 'counts',jsonb_build_object('auth_users',(select count(*) from auth.users),
   'profiles',(select count(*) from public.profiles),'tasks',(select count(*) from public.preparation_tasks),
   'recorded_minutes',(select coalesce(sum(recorded_minutes),0) from public.preparation_tasks),
   'targets',(select count(*) from public.preparation_targets),'institutes',(select count(*) from public.institutes),
   'memberships',(select count(*) from public.institute_members),'invitations',(select count(*) from crow_private.invites),
   'exams',(select count(*) from public.exams),'subjects',(select count(*) from public.subjects),
   'exam_subjects',(select count(*) from public.exam_subjects),'languages',(select count(*) from public.languages)),
 'rls', (select jsonb_object_agg(c.relname,c.relrowsecurity) from pg_class c
   join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in
   ('profiles','user_roles','creator_profiles','institutes','institute_members','preparation_tasks','preparation_targets')),
 'policy_fingerprint',(select md5(coalesce(string_agg(concat_ws('|',schemaname,tablename,policyname,cmd,
   roles::text,qual,with_check),E'\n' order by schemaname,tablename,policyname),''))
   from pg_policies where schemaname in ('public','crow_private')),
 'event_triggers',(select jsonb_agg(jsonb_build_object('name',evtname,'enabled',evtenabled,
   'owner',pg_get_userbyid(evtowner)) order by evtname) from pg_event_trigger)
) as preflight;
