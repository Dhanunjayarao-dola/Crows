import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const sql=await readFile(new URL('../supabase/migrations/005_daily_briefings.sql',import.meta.url),'utf8');
const md5=s=>createHash('md5').update(s).digest('hex');
const functions=[...sql.matchAll(/create function ([\w.]+)\([\s\S]*?as \$\$([\s\S]*?)\$\$;/gi)]
  .map(([,name,body])=>`('${name}','${md5(body)}')`);
if(functions.length<10)throw new Error('Unexpected function extraction');
const query=`-- Generated from 005. Read-only schema and permission verification.
with expected_functions(name,hash) as (values ${functions.join(',\n')}),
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
) as verification;`;
await writeFile(new URL('../supabase/tests/phase3_postverify.generated.sql',import.meta.url),query+'\n');
