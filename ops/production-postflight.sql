-- Run with CLI --read-only after authorized initialization. No user data returned.
select jsonb_build_object(
 'checked_at',now(),
 'auth_users',(select count(*) from auth.users),
 'languages',(select count(*) from public.languages),
 'exams',(select count(*) from public.exams),
 'subjects',(select count(*) from public.subjects),
 'mappings',(select count(*) from public.exam_subjects),
 'orders',(select count(*) from crow_private.market_orders),
 'ledger_rows',(select count(*) from crow_private.market_ledger),
 'briefings',(select count(*) from public.daily_briefings),
 'payment_switches',(select jsonb_build_object('simulation',simulation_enabled,
   'gateway_test',gateway_test_enabled) from crow_private.market_settings where singleton),
 'tables_without_rls',(select coalesce(jsonb_agg(n.nspname||'.'||c.relname),'[]'::jsonb)
   from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname in ('public','crow_private') and c.relkind in ('r','p') and not c.relrowsecurity),
 'buckets',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'public',public,
   'limit',file_size_limit)),'[]'::jsonb) from storage.buckets),
 'policy_counts',(select coalesce(jsonb_object_agg(schemaname||'.'||tablename,n),'{}'::jsonb)
   from (select schemaname,tablename,count(*) n from pg_policies
     where schemaname in ('public','crow_private','storage') group by 1,2) p),
 'private_schema_anon_usage',has_schema_privilege('anon','crow_private','USAGE')
) as verification;
