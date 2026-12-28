-- Read-only catalog inspection for the Phase 2A dependency surface.
select jsonb_build_object(
 'checked_at',now(),
 'constraints',(select jsonb_agg(jsonb_build_object('table',c.relname,'name',k.conname,
   'definition',pg_get_constraintdef(k.oid)) order by c.relname,k.conname)
   from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname in
   ('exams','subjects','exam_subjects','preparation_tasks','preparation_targets')),
 'permissions',jsonb_build_object(
   'anon_tasks_select',has_table_privilege('anon','public.preparation_tasks','SELECT'),
   'anon_shared_rpc',has_function_privilege('anon','public.crow_shared_tasks(text)','EXECUTE'),
   'auth_private_invites_select',has_table_privilege('authenticated','crow_private.invites','SELECT'),
   'auth_profile_status_update',has_column_privilege('authenticated','public.profiles','account_status','UPDATE'),
   'auth_role_insert',has_table_privilege('authenticated','public.user_roles','INSERT'),
   'auth_task_insert',has_table_privilege('authenticated','public.preparation_tasks','INSERT'),
   'auth_task_title_insert',has_column_privilege('authenticated','public.preparation_tasks','title','INSERT'),
   'auth_task_date_update',has_column_privilege('authenticated','public.preparation_tasks','task_date','UPDATE'),
   'auth_task_notes_update',has_column_privilege('authenticated','public.preparation_tasks','notes','UPDATE'),
   'auth_target_insert',has_column_privilege('authenticated','public.preparation_targets','title','INSERT')),
 'policies',(select jsonb_agg(jsonb_build_object('table',tablename,'name',policyname,'command',cmd)
   order by tablename,policyname) from pg_policies where schemaname='public'
   and tablename in ('preparation_tasks','preparation_targets','creator_profiles','institute_members')),
 'security_definers',(select jsonb_agg(jsonb_build_object('name',p.proname,'definer',p.prosecdef,
   'settings',p.proconfig) order by p.proname) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where (n.nspname='crow_private' and p.proname='actor')
     or (n.nspname='public' and p.proname='crow_shared_tasks'))
) as preflight;
