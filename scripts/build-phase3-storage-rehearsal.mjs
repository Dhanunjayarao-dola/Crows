import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const migration=await readFile(new URL('../supabase/migrations/006_briefing_storage.sql',import.meta.url),'utf8');
if(!/^[\s\S]*\bbegin;[\s\S]*\bcommit;\s*$/i.test(migration) ||
  (migration.match(/^commit;\s*$/gim)||[]).length!==1) throw new Error('Unexpected transaction wrapper');
const body=migration.replace(/^begin;\s*$/im,'').replace(/^commit;\s*$/im,'');
const checks=`
do $$ begin
  if not exists(select from storage.buckets where id='crow-briefings' and not public
      and file_size_limit=104857600) then raise exception 'Private bucket mismatch'; end if;
  if not exists(select from pg_policies where schemaname='storage' and tablename='objects'
      and policyname='crow_briefing_storage_guard' and permissive='RESTRICTIVE') then
    raise exception 'Storage guard missing'; end if;
  if exists(select from pg_class c join pg_namespace n on n.oid=c.relnamespace
      where n.nspname='crow_private' and c.relname in
      ('briefing_limits','briefing_reservations','briefing_playback_limits') and not c.relrowsecurity)
    then raise exception 'RLS missing'; end if;
  if has_function_privilege('authenticated','public.crow_briefing_upload(uuid)','execute')
    or has_function_privilege('authenticated','public.crow_briefing_uploaded(uuid)','execute')
    or has_function_privilege('anon','public.crow_briefing_reserve(uuid,bigint,text)','execute')
    or has_function_privilege('authenticated','public.crow_briefing_storage_usage()','execute')
    or not has_function_privilege('service_role','public.crow_briefing_storage_usage()','execute')
    then raise exception 'Unexpected function privileges'; end if;
  if has_table_privilege('authenticated','crow_private.briefing_reservations','select')
    or has_table_privilege('anon','crow_private.briefing_limits','select')
    then raise exception 'Private table exposed'; end if;
  raise notice 'CROW storage structural assertions passed';
end $$;
create temporary table p3_storage_actors on commit drop as
  select (select p.id from public.profiles p join public.user_roles r on r.user_id=p.id
    join public.creator_profiles c on c.user_id=p.id where r.role_code='individual_creator'
    and p.account_status='active' order by p.id limit 1) creator,
    (select p.id from public.profiles p join public.user_roles r on r.user_id=p.id
    where r.role_code='student' and p.account_status='active'
      and not exists(select from public.creator_profiles c where c.user_id=p.id)
    order by p.id limit 1) student;
create temporary table p3_storage_item(id uuid) on commit drop;
grant select on p3_storage_actors to authenticated;
grant select,insert on p3_storage_item to authenticated;
do $$ begin
  if exists(select from p3_storage_actors where creator is null or student is null)
    then raise exception 'Eligible existing actors missing'; end if;
end $$;
select set_config('request.jwt.claim.sub',(select creator::text from p3_storage_actors),true);
set local role authenticated;
insert into p3_storage_item select public.crow_briefing_draft(jsonb_build_object(
  'title','Rollback storage test','category','concept','topic','Test topic',
  'exam',(select slug from public.exams order by slug limit 1),
  'subject',(select slug from public.subjects order by slug limit 1),'language','en'));
select public.crow_briefing_reserve(id,100,'video/mp4') is not null as reserved from p3_storage_item;
do $$ begin
  begin
    perform public.crow_briefing_complete((select id from p3_storage_item));
    raise exception 'Missing upload accepted';
  exception when invalid_parameter_value then null; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub',(select student::text from p3_storage_actors),true);
set local role authenticated;
do $$ begin
  begin
    perform public.crow_briefing_ticket((select id from p3_storage_item));
    raise exception 'Private ticket accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
`;
const sql="begin;\nset local lock_timeout='3s';\nset local statement_timeout='60s';\n"+body+checks+'\nrollback;\n';
const path=process.argv[2]||join(tmpdir(),'crow-006-rollback.sql');
await writeFile(path,sql);
console.log('Rehearsal:',path);
console.log('SHA-256:',createHash('sha256').update(sql).digest('hex'));
