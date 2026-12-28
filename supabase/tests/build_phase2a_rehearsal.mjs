// Generate a SQL Editor rehearsal locally. This script never connects to a database.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const migration = readFileSync(new URL('../migrations/003_preparation_foundation.sql', import.meta.url), 'utf8');
if (!/^--[^\n]*\r?\nbegin;\s*$/m.test(migration.slice(0, migration.indexOf('create table'))) ||
    !/\bcommit;\s*$/i.test(migration)) throw new Error('Unexpected migration transaction envelope');
const body = migration.replace(/^begin;\s*$/m, '').replace(/\bcommit;\s*$/i, '');
if (/^\s*(commit|rollback|start transaction|end transaction|begin);/im.test(body))
  throw new Error('Unexpected transaction control');
const hash = createHash('sha256').update(migration).digest('hex');
const before = `-- Generated locally from 003. SHA256: ${hash}
-- Requires separately approved development project and external-hook review.
-- Execute the entire file in one SQL Editor transaction. Never select fragments.
begin;
set local lock_timeout='2s';
set local statement_timeout='60s';
do $$
declare v boolean; names text[];
begin
  if current_user <> 'postgres' or auth.uid() is not null then
    raise exception 'Stop: clean postgres SQL Editor session required'; end if;
  if to_regclass('supabase_migrations.schema_migrations') is null then
    raise exception 'Stop: migration history missing'; end if;
  execute $q$select count(*)=2 from supabase_migrations.schema_migrations where version in ('001','002')$q$ into v;
  if not v then raise exception 'Stop: 001/002 tracking missing'; end if;
  execute $q$select exists(select from supabase_migrations.schema_migrations where version='003')$q$ into v;
  if v then raise exception 'Stop: 003 already tracked'; end if;
  if to_regclass('public.canonical_topics') is not null
    or to_regclass('public.syllabuses') is not null
    or to_regprocedure('public.crow_preparation_change(text,jsonb)') is not null
    or exists(select from information_schema.columns where table_schema='public'
      and table_name='preparation_tasks' and column_name='nominal_date') then
    raise exception 'Stop: Phase 2A objects already present'; end if;
  select array_agg(evtname order by evtname) into names from pg_event_trigger where evtenabled <> 'D';
  if names is distinct from array['ensure_rls','issue_graphql_placeholder','issue_pg_cron_access',
    'issue_pg_graphql_access','issue_pg_net_access','pgrst_ddl_watch','pgrst_drop_watch']::text[] then
    raise exception 'Stop: event trigger inventory changed; review definitions'; end if;
end $$;
-- Hashes remain inside the transaction. No row contents or hashes are returned.
create temporary table crow_rehearsal_snapshot(table_name text primary key, fingerprint text not null) on commit drop;
create function pg_temp.crow_fingerprint(tbl text) returns text language plpgsql as $$
declare result text; expr text := 'to_jsonb(t)'; schema_name text := 'public';
begin
  if tbl='auth_users_count' then select count(*)::text into result from auth.users; return result; end if;
  if tbl='invites' then schema_name := 'crow_private'; end if;
  if tbl='preparation_tasks' then
    expr := expr || ' - array[''topic_id'',''syllabus_item_id'',''roadmap_item_id'',''target_id'',''timetable_rule_id'',''rule_revision_id'',''nominal_date'',''planned_time'',''schedule_state'',''schedule_version'',''request_key'']';
  elsif tbl='preparation_targets' then
    expr := expr || ' - array[''roadmap_id'',''request_key'']';
  end if;
  execute format('select md5(coalesce(string_agg((%s)::text, '','' order by (%s)::text),'''')) from %I.%I t',expr,expr,schema_name,tbl) into result;
  return result;
end $$;
insert into crow_rehearsal_snapshot
  select t,pg_temp.crow_fingerprint(t) from unnest(array['preparation_tasks','preparation_targets',
    'profiles','user_roles','creator_profiles','institutes','institute_members','faculty_profiles',
    'exams','subjects','exam_subjects','languages','invites','audit_logs','verification_requests',
    'notifications','auth_users_count']) t;
-- Migration body follows, without its transaction envelope.
`;
const after = `
-- Structural checks only. This does not establish multi-user HTTP/RLS acceptance.
do $$
declare t text;
begin
  foreach t in array array['canonical_topics','syllabuses','syllabus_items','topic_progress',
    'syllabus_item_progress','personal_roadmaps','roadmap_items','timetable_rules',
    'timetable_rule_revisions','task_schedule_events'] loop
    if not exists(select from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='public' and c.relname=t and c.relrowsecurity) then
      raise exception 'RLS missing on %',t; end if;
    if has_table_privilege('anon','public.'||t,'SELECT')
      or has_table_privilege('authenticated','public.'||t,'INSERT,UPDATE,DELETE,TRUNCATE') then
      raise exception 'Unexpected table privileges on %',t; end if;
  end loop;
  if has_function_privilege('anon','public.crow_preparation_change(text,jsonb)','EXECUTE')
    or not has_function_privilege('authenticated','public.crow_preparation_change(text,jsonb)','EXECUTE') then
    raise exception 'Unexpected RPC privileges'; end if;
  if exists(select from crow_rehearsal_snapshot s where s.fingerprint <> pg_temp.crow_fingerprint(s.table_name)) then
    raise exception 'Existing records changed or concurrent writes occurred'; end if;
end $$;
select 'CROW structural rehearsal passed; rollback still required' as result;
rollback;
`;
writeFileSync(new URL('./phase2a_rehearsal.generated.sql', import.meta.url), before + body + after);
console.log('Prepared rollback-only rehearsal. No database connection was made.');
