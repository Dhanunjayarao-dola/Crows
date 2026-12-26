-- Only on an approved, empty, isolated development database after 001 + 002.
-- Verify project identity and external hooks first. Run the entire file as postgres.
begin;
set local lock_timeout = '2s';
set local statement_timeout = '15s';
set local timezone = 'Asia/Kolkata';
do $$
begin
  if current_user <> 'postgres' or auth.uid() is not null then
    raise exception 'Use a clean postgres session without a user JWT';
  end if;
  if exists(select from auth.users) or exists(select from public.profiles)
     or exists(select from public.institutes) or exists(select from crow_private.invites) then
    raise exception 'Occupied database. Stop and use an empty development instance';
  end if;
  if exists (
    select from pg_trigger t join pg_class c on c.oid=t.tgrelid
    join pg_namespace n on n.oid=c.relnamespace
    where not t.tgisinternal and (c.oid='auth.users'::regclass or n.nspname in ('public','crow_private'))
    and t.tgfoid not in ('public.handle_new_auth_user()'::regprocedure,
      'public.handle_updated_at()'::regprocedure,'crow_private.check_share()'::regprocedure)
  ) then raise exception 'Unexpected trigger. Review external side effects first'; end if;
end $$;
create temporary table fixture (academy uuid, invitation uuid);
grant select,insert,update on fixture to authenticated;
create function pg_temp.check_true(ok boolean, message text) returns void
language plpgsql security invoker as $$
begin
  if ok is not true then raise exception 'FAILED: %', message; end if;
end $$;
create function pg_temp.denied(statement text) returns void
language plpgsql security invoker as $$
begin
  execute statement;
  raise exception 'Expected permission denied';
exception when insufficient_privilege then null;
end $$;
grant execute on function pg_temp.check_true(boolean,text), pg_temp.denied(text) to anon, authenticated;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('7c410000-0000-4000-8000-000000000001','crow-1b-1@example.invalid',now(),'{}'),
       ('7c410000-0000-4000-8000-000000000002','crow-1b-2@example.invalid',now(),'{}'),
       ('7c410000-0000-4000-8000-000000000003','crow-1b-3@example.invalid',now(),'{}'),
       ('7c410000-0000-4000-8000-000000000004','crow-1b-4@example.invalid',now(),'{}');

set local role anon;
select pg_temp.denied('select * from public.profiles');
select pg_temp.denied('select * from public.preparation_tasks');
select pg_temp.denied('select * from public.crow_creators()');
select pg_temp.denied('select * from public.crow_shared_tasks(''owner'')');
select pg_temp.denied('select * from public.institutes');
select pg_temp.denied('select * from public.crow_academies()');

reset role;
select set_config('request.jwt.claim.sub', '7c410000-0000-4000-8000-000000000001', true);
set local role authenticated;
select pg_temp.denied($q$insert into public.user_roles(user_id,role_code) values(auth.uid(),'platform_admin')$q$);
select pg_temp.denied($q$update public.profiles set account_status='active' where id=auth.uid()$q$);
select pg_temp.denied($q$insert into public.verification_requests(requester_user_id,status)
  values(auth.uid(),'approved')$q$);
select pg_temp.denied($q$insert into public.institute_members(member_role) values('institute_admin')$q$);
select pg_temp.denied($q$update public.institutes set verification_status='verified' where created_by=auth.uid()$q$);
select pg_temp.denied($q$select public.has_role(auth.uid(),'student')$q$);
select pg_temp.denied($q$select public.crow_request_deletion('wrong@example.invalid')$q$);
select public.crow_activate_creator('{"displayHandle":"owner","bio":"Teaching","preparationMode":"public","verificationStatus":"verified"}');
select public.crow_activate_creator('{"displayHandle":"owner","bio":"Teaching","preparationMode":"public"}');
select pg_temp.check_true((select count(*)=1 from public.user_roles where role_code='individual_creator'),'idempotent role');
select pg_temp.check_true((select verification_status='unverified' from public.creator_profiles),'verification ignored');
select pg_temp.denied($q$update public.creator_profiles set verification_status='verified' where user_id=auth.uid()$q$);
update public.profiles set privacy_level='public' where id=auth.uid();
insert into public.preparation_tasks(user_id,exam_slug,subject_slug,title,notes,is_public,task_date) values
  (auth.uid(),'gate','network-theory','shared','never disclose',true,current_date-1),
  (auth.uid(),'gate','network-theory','private','secret',false,current_date-1),
  (auth.uid(),'gate','network-theory','future','draft',true,current_date+2);
insert into public.preparation_targets(user_id,title,exam_slug,target_date) values(auth.uid(),'goal','gate',current_date);
insert into fixture(academy)
  select (public.crow_create_institute('{"name":"A","slug":"crow-1b-a","officialEmail":"a@example.invalid","verificationStatus":"verified"}')->>'id')::uuid;
select pg_temp.check_true((public.crow_dashboard(academy)->>'can_manage_institute')::boolean,'first admin') from fixture;
select pg_temp.check_true(public.crow_dashboard(academy)#>>'{institute,verification_status}'='pending','institute status') from fixture;
update fixture set invitation=(public.crow_invite(academy,
  '{"fullName":"Test faculty","email":"crow-1b-2@example.invalid","assignedBatches":["A"]}')->>'id')::uuid;
do $$
begin
  perform public.crow_create_institute('{"name":"Bad","slug":"crow-1b-fail","officialEmail":"a@example.invalid",
    "initialFacultyEmail":"invalid","initialFacultyName":"Test"}');
  raise exception 'Invalid initial invitation should abort onboarding';
exception when check_violation then null;
end $$;
select pg_temp.check_true((select count(*)=1 from public.crow_memberships()),'bootstrap rollback');

reset role;
select set_config('request.jwt.claim.sub', '7c410000-0000-4000-8000-000000000003', true);
set local role authenticated;
select public.crow_create_institute('{"name":"B","slug":"crow-1b-b","officialEmail":"b@example.invalid"}');
select pg_temp.denied('select public.crow_dashboard(academy) from fixture');
select pg_temp.denied($q$select public.crow_invite(academy,'{}') from fixture$q$);
select pg_temp.denied('select public.crow_accept(invitation) from fixture');
select pg_temp.check_true(not exists(select from public.crow_invitations()),'wrong recipient');
select pg_temp.check_true(not exists(select from public.crow_academies('crow-1b-a')),'pending academy hidden');
select pg_temp.check_true(not exists(select from public.profiles where id='7c410000-0000-4000-8000-000000000001'),'public account fields');
select pg_temp.check_true(not exists(select from public.preparation_tasks),'direct task privacy');
select pg_temp.check_true(not exists(select from public.preparation_targets),'targets private');
select pg_temp.denied($q$insert into public.preparation_tasks(user_id,exam_slug,subject_slug,title)
  values('7c410000-0000-4000-8000-000000000001','gate','network-theory','wrong owner')$q$);
select pg_temp.check_true((select count(*)=1 and bool_and(title='shared' and
  (to_jsonb(t)-array['id','title','exam_slug','subject_slug','task_date','status'])='{}'::jsonb)
  from public.crow_shared_tasks('owner') t),'exact public projection');
select pg_temp.check_true(not exists(select from public.crow_creators() as c(item)
  where c.item ?| array['email','verification_notes','user_id']),'creator projection');
do $$
begin
  perform public.crow_activate_creator('{"displayHandle":"owner","bio":"conflict"}');
  raise exception 'Expected duplicate handle';
exception when unique_violation then null;
end $$;
select pg_temp.check_true(not exists(select from public.user_roles where role_code='individual_creator'),'activation rollback');

reset role;
select set_config('request.jwt.claim.sub', '7c410000-0000-4000-8000-000000000002', true);
set local role authenticated;
select pg_temp.check_true((select count(*)=1 from public.crow_invitations()),'recipient inbox');
select public.crow_accept(invitation) from fixture;
select pg_temp.denied('select public.crow_accept(invitation) from fixture');
select pg_temp.denied($q$select public.crow_invite(academy,'{}') from fixture$q$);
select pg_temp.denied('select * from public.institute_members');
select pg_temp.denied('select * from crow_private.invites');
select pg_temp.denied($q$update public.institute_members set member_role='institute_admin' where user_id=auth.uid()$q$);
select pg_temp.check_true(jsonb_array_length(public.crow_dashboard(academy)->'members')=1
  and public.crow_dashboard(academy)#>>'{members,0,assigned_batches,0}'='A','faculty scope') from fixture;

reset role;
select set_config('request.jwt.claim.sub', '7c410000-0000-4000-8000-000000000001', true);
set local role authenticated;
update public.creator_profiles set preparation_mode='private' where user_id=auth.uid();
select pg_temp.check_true((select count(*)=3 from public.preparation_tasks),'private owner access');
select pg_temp.denied($q$update public.preparation_tasks set is_public=true where user_id=auth.uid() and title='private'$q$);
update fixture set invitation=(public.crow_invite(academy,
  '{"fullName":"Expired","email":"crow-1b-4@example.invalid"}')->>'id')::uuid;
reset role;
update crow_private.invites set expires_at=now()-interval '1 hour' where id=(select invitation from fixture);
update public.institute_members set status='revoked' where user_id='7c410000-0000-4000-8000-000000000002'
  and institute_id=(select academy from fixture);
reset role;
select set_config('request.jwt.claim.sub', '7c410000-0000-4000-8000-000000000002', true);
set local role authenticated;
select pg_temp.check_true(not exists(select from public.crow_shared_tasks('owner')),'private mode revocation');
select pg_temp.check_true(exists(select from public.crow_creators('owner')),'teaching identity remains');
select pg_temp.denied('select public.crow_dashboard(academy) from fixture');
reset role;
select set_config('request.jwt.claim.sub', '7c410000-0000-4000-8000-000000000004', true);
set local role authenticated;
select pg_temp.denied('select public.crow_accept(invitation) from fixture');
select public.crow_request_deletion('crow-1b-4@example.invalid');
select pg_temp.denied('select * from public.profiles');
select pg_temp.denied('select public.crow_memberships()');
select pg_temp.denied('select * from public.crow_creators()');
reset role;
update public.profiles set account_status='suspended' where id='7c410000-0000-4000-8000-000000000001';
reset role;
select set_config('request.jwt.claim.sub', '7c410000-0000-4000-8000-000000000001', true);
set local role authenticated;
select pg_temp.denied('select public.crow_dashboard(academy) from fixture');
select pg_temp.denied('select * from public.preparation_tasks');
select pg_temp.denied($q$select public.crow_activate_creator('{}')$q$);
reset role;
select pg_temp.check_true(not exists(select from public.institutes where slug='crow-1b-fail'),'no orphan academy');
select pg_temp.check_true((select account_status='pending_deletion' from public.profiles where id='7c410000-0000-4000-8000-000000000004'),'pending preserved');
rollback;
-- Independent postcondition after the rollback. Only report booleans.
select not exists(select from auth.users where id::text like '7c410000-0000-4000-8000-00000000000%')
  and not exists(select from public.institutes where slug in ('crow-1b-a','crow-1b-b','crow-1b-fail'))
  and not exists(select from crow_private.invites where email like 'crow-1b-%@example.invalid')
  as fixtures_absent;
