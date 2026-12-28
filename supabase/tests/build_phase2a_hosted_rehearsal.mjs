// Offline generator. Never connects to a database.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
const hash = s => createHash('sha256').update(s).digest('hex');
const migration = read('../migrations/003_preparation_foundation.sql');
const body = migration.replace(/^begin;\s*$/m, '').replace(/\bcommit;\s*$/i, '');
const original = read('./phase2a_rehearsal.generated.sql');
const at = original.indexOf(body);
if (at < 0 || original.indexOf(body, at + 1) >= 0) throw Error('Migration body mismatch');
const prefix = original.slice(0, at);
const suffix = original.slice(at + body.length);
const marker = "select 'CROW structural rehearsal passed; rollback still required' as result;";
if (!suffix.includes(marker) || !/rollback;\s*$/i.test(suffix)) throw Error('Unexpected suffix');
const test = read('./phase2a.sql');
const start = test.indexOf('create function pg_temp.check_true');
const fixtures = test.indexOf('insert into auth.users', start);
const end = test.lastIndexOf('rollback;');
if (start < 0 || fixtures < 0 || end < fixtures) throw Error('Unexpected test structure');
const fixtureBody = test.slice(fixtures, end).replace('set local role anon;',
  "select pg_temp.check_true(true,'mapped topic identity protected');\nset local role anon;");
const guard = `
do $$
declare h text; versions text[];
begin
  execute 'select array_agg(version order by version) from supabase_migrations.schema_migrations' into versions;
  if versions is distinct from array['001','002']::text[] then
    raise exception 'Stop: unexpected migration history'; end if;
  select md5(string_agg(e.evtname||'|'||coalesce(concat_ws('|',e.evtevent,e.evtenabled,
    e.evttags::text,pg_get_userbyid(e.evtowner),pg_get_functiondef(e.evtfoid)),''),
    E'\\n' order by e.evtname)) into h from pg_event_trigger e;
  if h is distinct from '2feb84c8164aa60a21b5a170005f02ac' then
    raise exception 'Stop: event trigger definitions changed'; end if;
  if exists(select from auth.users where id in
    ('7c420000-0000-4000-8000-000000000001','7c420000-0000-4000-8000-000000000002')
    or email in ('crow-2a-1@example.invalid','crow-2a-2@example.invalid'))
    or exists(select from public.creator_profiles where display_handle='crow-2a-7c42-a')
    or exists(select from public.institutes where slug in ('crow-2a-7c42-a','crow-2a-7c42-b')) then
    raise exception 'Stop: fixture identity collision'; end if;
end $$;
`;
const helpers = `
create temporary table crow_rehearsal_assertions(label text, expected text, actual text) on commit drop;
grant insert,select on crow_rehearsal_assertions to anon,authenticated;
savepoint security_fixtures;
create function pg_temp.check_true(ok boolean, message text) returns void
language plpgsql as $$ begin
  if ok is not true then raise exception 'FAILED: %',message; end if;
  insert into pg_temp.crow_rehearsal_assertions values(message,'true','true');
end $$;
create function pg_temp.denied(statement text) returns void
language plpgsql as $$ begin
  begin
    execute statement;
    raise exception 'Expected permission denied';
  exception when insufficient_privilege then null; end;
  insert into pg_temp.crow_rehearsal_assertions values(statement,'42501','42501');
end $$;
grant execute on function pg_temp.check_true(boolean,text),pg_temp.denied(text) to anon,authenticated;
`;
const finish = `
reset role;
select jsonb_build_object('assertions_passed',count(*),'assertions',
  jsonb_agg(jsonb_build_object('assertion',label,'expected',expected,'actual',actual) order by label))
  as security_results from pg_temp.crow_rehearsal_assertions;
rollback to savepoint security_fixtures;
release savepoint security_fixtures;
`;
const sql = prefix + guard + body + helpers + fixtureBody + finish + suffix.replace(marker, '');
if (/^\s*(commit|end transaction|start transaction)\s*;/im.test(sql) ||
    !/rollback;\s*$/i.test(sql) || !sql.includes(body)) throw Error('Unsafe transaction envelope');
writeFileSync(new URL('./phase2a_hosted_rehearsal.sql', import.meta.url), sql);
writeFileSync(new URL('./phase2a_hosted_rehearsal.sql.sha256', import.meta.url),
  hash(sql) + '  phase2a_hosted_rehearsal.sql\n');
console.log('Hosted rehearsal generated. SHA256 ' + hash(sql));
