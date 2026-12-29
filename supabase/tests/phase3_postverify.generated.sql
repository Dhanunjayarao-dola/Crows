-- Generated from 005. Read-only schema and permission verification.
with expected_functions(name,hash) as (values ('crow_private.briefing_creator','b82ed08724abb63dd2ea3bde5e21784b'),
('public.crow_briefings','96350b5d56960f25ae0330c71bafa737'),
('public.crow_briefing_draft','54b3b34b83d4a49a18301b7c3ac3a4b8'),
('public.crow_briefing_action','0c2ec4c5fc9e0126aac5a5ac9346b208'),
('public.crow_briefing_media','da81cc15d5866b4cf933e0c3b924397e'),
('public.crow_briefing_upload','40275bbe9dec83e992eb0b9f83d6624e'),
('public.crow_briefing_uploaded','88e8b3f024478b0a782333d69371ab58'),
('public.crow_briefing_claim','54fb3dd40d5e12719abd16239c47a166'),
('public.crow_briefing_finish','8c9453b2350ecf355c79d1da7a80ca9a'),
('public.crow_briefing_moderate','4985194130c43a2d678e46f04c27bf55'),
('public.crow_briefing_reports','3101ea547776ffc24def192656e4604b'),
('public.crow_briefing_impact','f3161939f9440c6761ea259bdf9837d5'),
('public.crow_public_impact','a5a9f7c40c722d5c98ac380466aa7d29')),
actual_functions as (
  select n.nspname||'.'||p.proname as name,p.oid,p.prosecdef,p.proconfig,md5(p.prosrc) as hash
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','crow_private') and p.proname like 'crow_briefing%' or
    (n.nspname||'.'||p.proname) in (select name from expected_functions)
), expected_tables(name) as (values ('public.daily_briefings'),('public.briefing_follows'),
  ('public.briefing_saves'),('public.briefing_reach'),('public.briefing_feedback'),
  ('public.briefing_reports'),('crow_private.briefing_upload_attempts'))
select jsonb_build_object(
  'functions_expected',(select count(*) from expected_functions),
  'function_bodies_matched',(select count(*) from expected_functions e join actual_functions a using(name,hash)),
  'unsafe_definers',(select count(*) from actual_functions where not prosecdef or not coalesce(proconfig,'{}') @> array['search_path=""']),
  'tables_present',(select count(*) from expected_tables where to_regclass(name) is not null),
  'rls_enabled',(select count(*) from expected_tables e join pg_class c on c.oid=to_regclass(e.name) where c.relrowsecurity),
  'client_table_grants',(select count(*) from expected_tables e where has_table_privilege('anon',to_regclass(e.name),'SELECT,INSERT,UPDATE,DELETE')
    or has_table_privilege('authenticated',to_regclass(e.name),'SELECT,INSERT,UPDATE,DELETE')),
  'anonymous_function_grants',(select count(*) from actual_functions where has_function_privilege('anon',oid,'EXECUTE')),
  'worker_exposure',(select count(*) from actual_functions where name in ('public.crow_briefing_claim','public.crow_briefing_finish')
    and has_function_privilege('authenticated',oid,'EXECUTE')),
  'invalid_indexes',(select count(*) from pg_index i where i.indrelid in (select to_regclass(name) from expected_tables) and not i.indisvalid),
  'unvalidated_constraints',(select count(*) from pg_constraint c where c.conrelid in (select to_regclass(name) from expected_tables) and not c.convalidated),
  'briefings',(select count(*) from public.daily_briefings),
  'fixture_rows',(select jsonb_build_object(
    'follows',(select count(*) from public.briefing_follows),'saves',(select count(*) from public.briefing_saves),
    'reach',(select count(*) from public.briefing_reach),'feedback',(select count(*) from public.briefing_feedback),
    'reports',(select count(*) from public.briefing_reports),'uploads',(select count(*) from crow_private.briefing_upload_attempts))),
  'history',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations)
) as verification;
