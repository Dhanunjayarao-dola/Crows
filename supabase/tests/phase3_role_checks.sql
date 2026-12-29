-- Claim-only rehearsal. Never inserts or updates Auth users or existing application rows.
do $$ begin
  if current_user<>'postgres' or auth.uid() is not null then raise exception 'Unexpected session'; end if;
end $$;
create temporary table p3_users on commit drop as
select
  (select p.id from public.profiles p join auth.users u on u.id=p.id
    join public.user_roles r on r.user_id=p.id and r.role_code='individual_creator'
    join public.creator_profiles c on c.user_id=p.id
    where p.account_status='active' and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
    order by p.id limit 1) as creator_id,
  (select p.id from public.profiles p join auth.users u on u.id=p.id
    join public.user_roles r on r.user_id=p.id and r.role_code='student'
    where p.account_status='active' and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until<=now())
      and not exists(select from public.user_roles x where x.user_id=p.id and x.role_code in ('individual_creator','platform_admin'))
    order by p.id limit 1) as student_id;
do $$ begin
  if not exists(select from p3_users where creator_id is not null and student_id is not null and creator_id<>student_id) then
    raise exception 'Two eligible distinct existing identities required'; end if;
end $$;
create temporary table p3_fixture(id uuid, token uuid) on commit drop;
create function pg_temp.p3_check(ok boolean,label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAILED: %',label; end if; end $$;
create function pg_temp.p3_denied(stmt text,expected text default '42501') returns void language plpgsql as $$
begin
  begin execute stmt;
  exception when others then
    if sqlstate=expected then return; end if; raise;
  end;
  raise exception 'Expected denial: %',stmt;
end $$;
grant select on p3_users to authenticated;
grant select,insert,update on p3_fixture to authenticated;
grant execute on function pg_temp.p3_check(boolean,text),pg_temp.p3_denied(text,text) to authenticated,anon;
set local role anon;
select pg_temp.p3_denied('select public.crow_briefings()');
select pg_temp.p3_denied('select * from public.daily_briefings');
reset role;
select set_config('request.jwt.claim.sub',(select creator_id::text from p3_users),true);
set local role authenticated;
insert into p3_fixture(id) values(public.crow_briefing_draft(jsonb_build_object('title','Rollback fixture lesson',
  'description','Transaction-only test','category','concept','exam',(select slug from public.exams limit 1),
  'subject',(select slug from public.subjects limit 1),'topic','Rollback fixture topic','language','en')));
select pg_temp.p3_check((select count(*)=1 from p3_fixture f cross join lateral public.crow_briefings(own_only=>true,item_id=>f.id) b),'creator owns draft');
select pg_temp.p3_denied('select public.crow_briefing_claim()');
select public.crow_briefing_upload(id) is not null as upload_authorized from p3_fixture;
select public.crow_briefing_uploaded(id) from p3_fixture;
reset role;
update p3_fixture set token=(public.crow_briefing_claim()->>'lease_token')::uuid;
select pg_temp.p3_check(public.crow_briefing_finish(id,token,30,'processed/'||id||'/'||token,false,true),'worker completion') from p3_fixture;
select set_config('request.jwt.claim.sub',(select student_id::text from p3_users),true);
set local role authenticated;
select pg_temp.p3_check((select count(*)=0 from p3_fixture f cross join lateral public.crow_briefings(item_id=>f.id) b),'ready not discoverable');
select pg_temp.p3_denied('select public.crow_briefing_media(id) from p3_fixture');
select pg_temp.p3_denied('select public.crow_briefing_draft(''{"title":"Unauthorized"}'')');
select pg_temp.p3_denied('select public.crow_briefing_action(id,''remove'') from p3_fixture');
select pg_temp.p3_denied('select public.crow_briefing_moderate(null,''remove'')');
select pg_temp.p3_denied('select * from public.briefing_saves');
select pg_temp.p3_denied('select * from crow_private.invites');
select pg_temp.p3_denied('select * from public.institute_members');
select pg_temp.p3_denied('select public.crow_dashboard(''7c450000-0000-4000-8000-000000000099'')');
select pg_temp.p3_check(not exists(select from public.preparation_tasks where user_id<>auth.uid()),'preparation isolation');
reset role;
select set_config('request.jwt.claim.sub',(select creator_id::text from p3_users),true);
set local role authenticated;
select public.crow_briefing_action(id,'publish') from p3_fixture;
select pg_temp.p3_denied('select public.crow_briefing_action(id,''follow'') from p3_fixture','P0001');
select public.crow_briefing_action(id,'reach',true,'30') from p3_fixture;
select pg_temp.p3_denied('select public.crow_briefing_action(id,''helpful'') from p3_fixture','P0001');
reset role;
select set_config('request.jwt.claim.sub',(select student_id::text from p3_users),true);
set local role authenticated;
select pg_temp.p3_check((select count(*)=1 from p3_fixture f cross join lateral public.crow_briefings(item_id=>f.id) b),'published discovery');
select pg_temp.p3_check((select public.crow_briefing_media(id)->>'media_key' is not null from p3_fixture),'published media');
select public.crow_briefing_action(id,'save',true) from p3_fixture;
select public.crow_briefing_action(id,'save',true) from p3_fixture;
select public.crow_briefing_action(id,'follow',true) from p3_fixture;
select public.crow_briefing_action(id,'follow',true) from p3_fixture;
select public.crow_briefing_action(id,'reach',true,'10') from p3_fixture;
select public.crow_briefing_action(id,'reach',true,'10') from p3_fixture;
select public.crow_briefing_action(id,'helpful',true) from p3_fixture;
select public.crow_briefing_action(id,'report',true,'misleading:Rollback fixture') from p3_fixture;
reset role;
select set_config('request.jwt.claim.sub',(select creator_id::text from p3_users),true);
set local role authenticated;
select pg_temp.p3_check((public.crow_briefing_impact()->>'learners')::int=1,'unique reach excludes creator');
select pg_temp.p3_check((public.crow_briefing_impact()->>'savers')::int=1,'unique savers');
select pg_temp.p3_check((public.crow_briefing_impact()->>'followers')::int=1,'unique followers');
select pg_temp.p3_check((public.crow_briefing_impact()->>'helpful')::int=1,'helpful feedback');
select public.crow_briefing_action(id,'remove') from p3_fixture;
reset role;
select set_config('request.jwt.claim.sub',(select student_id::text from p3_users),true);
set local role authenticated;
select pg_temp.p3_check((select count(*)=0 from p3_fixture f cross join lateral public.crow_briefings(item_id=>f.id) b),'removed discovery');
select pg_temp.p3_denied('select public.crow_briefing_media(id) from p3_fixture');
select pg_temp.p3_denied('select public.crow_briefing_action(id,''save'') from p3_fixture');
reset role;
select set_config('request.jwt.claim.sub','',true);
select 'Phase 3 claim checks passed; independently verify rollback' as result;
