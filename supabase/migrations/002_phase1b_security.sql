-- Apply after 001 as the trusted migration owner. No client role owns these objects.
begin;
create schema crow_private;
revoke all on schema crow_private from public, anon, authenticated;
grant usage on schema crow_private to authenticated;

-- Target CROW objects only. Replace every policy from 001, including permissive FOR ALL.
drop policy "roles_read_all" on public.roles;
drop policy "languages_read_active" on public.languages;
drop policy "exams_read_active" on public.exams;
drop policy "subjects_read_active" on public.subjects;
drop policy "exam_subjects_read_all" on public.exam_subjects;
drop policy "profiles_select_own_or_public" on public.profiles;
drop policy "profiles_update_own" on public.profiles;
drop policy "user_roles_select_own" on public.user_roles;
drop policy "user_roles_self_activate_creator" on public.user_roles;
drop policy "creator_profiles_select_all" on public.creator_profiles;
drop policy "creator_profiles_insert_own" on public.creator_profiles;
drop policy "creator_profiles_update_own" on public.creator_profiles;
drop policy "institutes_select_verified_or_member" on public.institutes;
drop policy "institutes_insert_authenticated" on public.institutes;
drop policy "institutes_update_admin" on public.institutes;
drop policy "institute_members_select_authorized" on public.institute_members;
drop policy "institute_members_manage_by_admin" on public.institute_members;
drop policy "faculty_profiles_select_all" on public.faculty_profiles;
drop policy "verification_requests_select_own_or_admin" on public.verification_requests;
drop policy "verification_requests_insert_own" on public.verification_requests;
drop policy "preparation_tasks_select_privacy" on public.preparation_tasks;
drop policy "preparation_tasks_manage_own" on public.preparation_tasks;
drop policy "preparation_targets_manage_own" on public.preparation_targets;
drop policy "notifications_manage_own" on public.notifications;
drop policy "audit_logs_admin_select" on public.audit_logs;

do $$
declare
  t text;
begin
  foreach t in array array['profiles','roles','user_roles','creator_profiles','institutes',
    'institute_members','faculty_profiles','verification_requests','languages','exams',
    'subjects','exam_subjects','preparation_tasks','preparation_targets','notifications','audit_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    if exists(select from pg_policies where schemaname='public' and tablename=t) then
      raise exception 'Unexpected policy on %. Review migration drift first.', t;
    end if;
  end loop;
end $$;
revoke execute on function public.has_role(uuid,text), public.is_institute_admin(uuid,uuid),
  public.handle_updated_at(), public.handle_new_auth_user() from public, anon, authenticated;
alter function public.handle_new_auth_user() set search_path = '';
alter function public.handle_updated_at() set search_path = '';
alter function public.is_institute_admin(uuid,uuid) set search_path = '';
alter function public.has_role(uuid,text) set search_path = '';

create function crow_private.actor() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null or not exists (
    select from public.profiles p join auth.users u on u.id=p.id
    where p.id=uid and p.account_status='active' and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until <= now())
  ) then raise exception 'Account access unavailable' using errcode='42501'; end if;
  return uid;
end $$;
revoke all on function crow_private.actor() from public, anon, authenticated;
grant execute on function crow_private.actor() to authenticated;

-- No direct client access to institute, invitation, audit or verification base tables.
grant select on public.profiles, public.user_roles, public.creator_profiles,
  public.preparation_tasks, public.preparation_targets, public.notifications,
  public.exams, public.subjects, public.languages, public.exam_subjects to authenticated;
grant update(full_name,avatar_url,preferred_languages,target_exam_slugs,target_subject_slugs,
  preparation_stage,target_exam_date,privacy_level,onboarding_completed) on public.profiles to authenticated;
grant update(preparation_mode) on public.creator_profiles to authenticated;
grant insert(user_id,exam_slug,subject_slug,title,notes,planned_minutes,recorded_minutes,status,task_date,is_public),
  update(status,recorded_minutes,notes,is_public) on public.preparation_tasks to authenticated;
grant insert(user_id,exam_slug,subject_slug,title,target_date,target_type) on public.preparation_targets to authenticated;
grant update(is_read) on public.notifications to authenticated;

create policy self_profile on public.profiles for all to authenticated
  using (id=(select crow_private.actor())) with check(id=(select crow_private.actor()));
create policy self_user_roles on public.user_roles for all to authenticated
  using (user_id=(select crow_private.actor())) with check(user_id=(select crow_private.actor()));
create policy self_creator_profiles on public.creator_profiles for all to authenticated
  using (user_id=(select crow_private.actor())) with check(user_id=(select crow_private.actor()));
create policy self_preparation_tasks on public.preparation_tasks for all to authenticated
  using (user_id=(select crow_private.actor())) with check(user_id=(select crow_private.actor()));
create policy self_preparation_targets on public.preparation_targets for all to authenticated
  using (user_id=(select crow_private.actor())) with check(user_id=(select crow_private.actor()));
create policy self_notifications on public.notifications for all to authenticated
  using (user_id=(select crow_private.actor())) with check(user_id=(select crow_private.actor()));
create policy read_exams on public.exams for select to authenticated
  using (is_active and (select crow_private.actor()) is not null);
create policy read_subjects on public.subjects for select to authenticated
  using (is_active and (select crow_private.actor()) is not null);
create policy read_languages on public.languages for select to authenticated
  using (is_active and (select crow_private.actor()) is not null);
create policy read_exam_subjects on public.exam_subjects for select to authenticated
  using ((select crow_private.actor()) is not null);

create function crow_private.check_share() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.is_public and not exists (
    select from public.creator_profiles c where c.user_id=new.user_id and c.preparation_mode='public'
  ) then raise exception 'Public creator mode required' using errcode='42501'; end if;
  return new;
end $$;
revoke all on function crow_private.check_share() from public, anon, authenticated;
create trigger validate_share before insert or update of is_public on public.preparation_tasks
  for each row execute function crow_private.check_share();

create function public.crow_request_deletion(confirmation text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := crow_private.actor();
begin
  if not exists(select from auth.users where id=uid and lower(email)=lower(trim(confirmation))) then
    raise exception 'Confirmation mismatch' using errcode='42501';
  end if;
  update public.profiles set account_status='pending_deletion', privacy_level='private'
    where id=uid and account_status='active';
  if not found then raise exception 'Account unavailable' using errcode='42501'; end if;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id)
    values(uid,'request_deletion','profile',uid::text);
end $$;

create function public.crow_activate_creator(payload jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := crow_private.actor();
begin
  if coalesce(trim(payload->>'bio'),'')='' or coalesce(payload->>'displayHandle','') !~ '^[a-z0-9][a-z0-9-]{0,79}$'
    then raise exception 'Invalid creator profile'; end if;
  insert into public.user_roles(user_id,role_code) values(uid,'individual_creator')
    on conflict (user_id,role_code) do nothing;
  if found then
    insert into public.audit_logs(actor_user_id,action,entity_type,entity_id)
      values(uid,'activate_creator','creator',uid::text);
  end if;
  insert into public.creator_profiles(user_id,display_handle,bio,education_background,expertise_subjects,
      exam_experience,teaching_languages,preparation_interests,preparation_mode,verification_notes,verification_status)
    values(uid,payload->>'displayHandle',trim(payload->>'bio'),coalesce(payload->>'educationBackground',''),
      array(select jsonb_array_elements_text(payload->'expertiseSubjects')),coalesce(payload->>'examExperience',''),
      array(select jsonb_array_elements_text(payload->'teachingLanguages')),
      array(select jsonb_array_elements_text(payload->'preparationInterests')),
      coalesce(payload->>'preparationMode','private'),payload->>'verificationNotes',
      case when nullif(trim(payload->>'verificationNotes'),'') is null then 'unverified' else 'pending' end)
    on conflict(user_id) do update set display_handle=excluded.display_handle,bio=excluded.bio,
      education_background=excluded.education_background,expertise_subjects=excluded.expertise_subjects,
      exam_experience=excluded.exam_experience,teaching_languages=excluded.teaching_languages,
      preparation_interests=excluded.preparation_interests,preparation_mode=excluded.preparation_mode,
      verification_notes=excluded.verification_notes,
      verification_status=case when creator_profiles.verification_status='unverified'
          and excluded.verification_status='pending' then 'pending'
        else creator_profiles.verification_status end;
end $$;

-- No profiles join exposing account names, IDs, dates, email or verification notes.
create function public.crow_creators(lookup text default null) returns setof jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform crow_private.actor();
  return query select jsonb_build_object('display_handle',c.display_handle,'full_name',c.display_handle,
      'bio',c.bio,'education_background',c.education_background,'expertise_subjects',c.expertise_subjects,
      'exam_experience',c.exam_experience,'teaching_languages',c.teaching_languages,
      'preparation_mode',c.preparation_mode,'verification_status',c.verification_status,
      'is_owner',c.user_id=auth.uid())
    from public.creator_profiles c join public.profiles p on p.id=c.user_id
    where p.account_status='active' and (lookup is null or c.display_handle=lookup);
end $$;

create function public.crow_shared_tasks(handle text)
returns table(id uuid,title text,exam_slug text,subject_slug text,task_date date,status text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform crow_private.actor();
  return query select t.id,t.title,t.exam_slug,t.subject_slug,t.task_date,t.status
    from public.preparation_tasks t join public.creator_profiles c on c.user_id=t.user_id
    join public.profiles p on p.id=t.user_id
    where c.display_handle=handle and p.account_status='active' and c.preparation_mode='public'
      and t.is_public and t.task_date <= (now() at time zone 'Asia/Kolkata')::date
    order by t.task_date desc;
end $$;

-- Opaque invitation IDs are locators only. Identity comes from the confirmed Auth email.
create table crow_private.invites (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes(id),
  invited_by uuid not null references public.profiles(id),
  email text not null check(email=lower(trim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+$'),
  full_name text not null check(trim(full_name)<>''),
  member_role text not null check(member_role in ('institute_faculty','institute_admin')),
  assigned_subjects text[] not null, assigned_batches text[] not null, qualifications text not null,
  expires_at timestamptz not null default now()+interval '7 days',
  accepted_at timestamptz, cancelled_at timestamptz
);
alter table crow_private.invites enable row level security;
revoke all on crow_private.invites from public, anon, authenticated;
create unique index one_pending_invite on crow_private.invites(institute_id,email)
  where accepted_at is null and cancelled_at is null;

create function public.crow_invite(academy uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := crow_private.actor();
  recipient text := lower(trim(payload->>'email'));
  invitation crow_private.invites;
  subjects text[] := array(select jsonb_array_elements_text(payload->'assignedSubjects'));
begin
  perform 1 from public.institute_members m where m.user_id=uid and m.institute_id=academy
    and m.status='active' and m.member_role='institute_admin' for share;
  if not found then raise exception 'Administrator required' using errcode='42501'; end if;
  if exists(select from auth.users u where lower(u.email)=recipient and
      (u.id=uid or exists(select from public.institute_members m where m.institute_id=academy
        and m.user_id=u.id and m.status='active'))) then raise exception 'Invalid invitation'; end if;
  if exists(select from unnest(subjects) s where not exists(
      select from public.subjects sub where sub.slug=s and sub.is_active)) then raise exception 'Unknown subject'; end if;
  update crow_private.invites set cancelled_at=now() where institute_id=academy
    and email=recipient and accepted_at is null and cancelled_at is null;
  insert into crow_private.invites(institute_id,invited_by,email,full_name,member_role,
      assigned_subjects,assigned_batches,qualifications)
    values(academy,uid,recipient,trim(payload->>'fullName'),coalesce(payload->>'memberRole','institute_faculty'),
      subjects,array(select jsonb_array_elements_text(payload->'assignedBatches')),coalesce(payload->>'qualifications',''))
    returning * into invitation;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id)
    values(uid,'invite_member','institute',academy::text);
  return to_jsonb(invitation) || jsonb_build_object('status','invited');
end $$;

create function public.crow_create_institute(payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := crow_private.actor(); inst public.institutes;
begin
  if coalesce(trim(payload->>'name'),'')='' or coalesce(payload->>'slug','')=''
    or coalesce(payload->>'officialEmail','') not like '%@%' then raise exception 'Invalid institute'; end if;
  insert into public.institutes(slug,name,official_email,official_phone,description,exam_categories,
    teaching_languages,policies_summary,verification_docs_meta,created_by)
  values(payload->>'slug',trim(payload->>'name'),trim(payload->>'officialEmail'),payload->>'officialPhone',
    coalesce(payload->>'description',''),array(select jsonb_array_elements_text(payload->'examCategories')),
    array(select jsonb_array_elements_text(payload->'teachingLanguages')),coalesce(payload->>'policiesSummary',''),
    case when nullif(payload->>'verificationDocName','') is null then '[]'::jsonb else
      jsonb_build_array(jsonb_build_object('fileName',payload->>'verificationDocName','status','pending')) end,uid)
    returning * into inst;
  insert into public.institute_members(institute_id,user_id,member_role,status,invited_by)
    values(inst.id,uid,'institute_admin','active',uid);
  insert into public.user_roles(user_id,role_code) values(uid,'coaching_institute'),(uid,'institute_admin')
    on conflict (user_id,role_code) do nothing;
  -- These are self-reported details for a reviewer, never an authority source.
  insert into public.verification_requests(requester_user_id,target_type,target_id,submitted_payload)
    values(uid,'institute',inst.id,jsonb_build_object('adminName',payload->>'adminName',
      'adminDesignation',payload->>'adminDesignation','documents',inst.verification_docs_meta));
  if coalesce(trim(payload->>'initialFacultyEmail'),'')<>'' or coalesce(trim(payload->>'initialFacultyName'),'')<>'' then
    perform public.crow_invite(inst.id,jsonb_build_object('email',payload->>'initialFacultyEmail',
      'fullName',payload->>'initialFacultyName','memberRole','institute_faculty'));
  end if;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id) values(uid,'bootstrap','institute',inst.id::text);
  return to_jsonb(inst);
end $$;

create function public.crow_invitations() returns setof jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := crow_private.actor();
begin
  return query select jsonb_build_object('id',v.id,'name',i.name,'member_role',v.member_role,
    'expires_at',v.expires_at,'assigned_subjects',v.assigned_subjects,'assigned_batches',v.assigned_batches)
    from crow_private.invites v join public.institutes i on i.id=v.institute_id
    join auth.users u on u.id=uid and lower(u.email)=v.email
    where accepted_at is null and cancelled_at is null and expires_at>now()
      and public.is_institute_admin(i.id,v.invited_by)
      and exists(select from public.profiles p where p.id=v.invited_by and p.account_status='active');
end $$;

create function public.crow_accept(invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := crow_private.actor(); v crow_private.invites; mid uuid;
begin
  select a.* into v from crow_private.invites a join auth.users u on u.id=uid and lower(u.email)=a.email
    where a.id=invitation and a.accepted_at is null and a.cancelled_at is null
    and a.invited_by<>uid for update of a;
  if not found or v.expires_at<=clock_timestamp() then
    raise exception 'Invitation unavailable' using errcode='42501'; end if;
  perform 1 from public.institute_members m join public.profiles p on p.id=m.user_id
    where m.user_id=v.invited_by and m.institute_id=v.institute_id and m.status='active'
      and m.member_role='institute_admin' and p.account_status='active' for share;
  if not found then raise exception 'Invitation unavailable' using errcode='42501'; end if;
  insert into public.institute_members as m(institute_id,user_id,member_role,assigned_subjects,assigned_batches,status,invited_by)
    values(v.institute_id,uid,v.member_role,v.assigned_subjects,v.assigned_batches,'active',v.invited_by)
    on conflict(institute_id,user_id) do update set member_role=excluded.member_role,
      assigned_subjects=excluded.assigned_subjects,assigned_batches=excluded.assigned_batches,
      invited_by=excluded.invited_by,status='active' where m.status<>'active' returning id into mid;
  if mid is null then raise exception 'Membership already active'; end if;
  if v.member_role='institute_faculty' then
    insert into public.faculty_profiles(institute_member_id,qualifications) values(mid,v.qualifications)
      on conflict(institute_member_id) do update set qualifications=excluded.qualifications;
  end if;
  insert into public.user_roles(user_id,role_code,granted_by) values(uid,v.member_role,v.invited_by)
    on conflict(user_id,role_code) do nothing;
  update crow_private.invites set accepted_at=clock_timestamp() where id=v.id;
  insert into public.audit_logs(actor_user_id,action,entity_type,entity_id)
    values(uid,'accept_invitation','institute',v.institute_id::text);
end $$;

create function public.crow_memberships() returns setof jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := crow_private.actor();
begin
  return query select jsonb_build_object('membership_id',m.id,'member_role',m.member_role,
    'assigned_subjects',m.assigned_subjects,'assigned_batches',m.assigned_batches,'status',m.status,
    'institute',jsonb_build_object('id',i.id,'name',i.name,'slug',i.slug))
    from public.institute_members m join public.institutes i on i.id=m.institute_id
    where m.user_id=uid and m.status='active' order by m.created_at desc, m.id;
end $$;

create function public.crow_dashboard(academy uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := crow_private.actor(); viewer text; admin boolean;
begin
  select member_role into viewer from public.institute_members where institute_id=academy and user_id=uid and status='active';
  if viewer is null then raise exception 'Active membership required' using errcode='42501'; end if;
  admin := viewer='institute_admin';
  return jsonb_build_object('viewer_role',viewer,'can_manage_institute',admin,
    'institute',(select jsonb_build_object('id',id,'name',name,'verification_status',verification_status,
      'official_email',official_email) from public.institutes where id=academy),
    'members',(select jsonb_agg(row_data) from (
      select jsonb_build_object('id',m.id,'user_id',m.user_id,'full_name',p.full_name,
        'member_role',m.member_role,'assigned_subjects',m.assigned_subjects,'assigned_batches',m.assigned_batches,
        'status',m.status,'qualifications',f.qualifications) as row_data
        from public.institute_members m join public.profiles p on p.id=m.user_id
        left join public.faculty_profiles f on f.institute_member_id=m.id
        where m.institute_id=academy and m.status='active' and (admin or m.user_id=uid)
      union all
      select to_jsonb(v)||jsonb_build_object('status','invited') from crow_private.invites v
        where admin and v.institute_id=academy and v.accepted_at is null and v.cancelled_at is null and v.expires_at>now()
    ) roster));
end $$;

create function public.crow_academies(lookup text default null) returns setof jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := crow_private.actor();
begin
  return query select jsonb_build_object('id',i.id,'name',i.name,'slug',i.slug,
    'description',i.description,'exam_categories',i.exam_categories,'teaching_languages',i.teaching_languages,
    'policies_summary',i.policies_summary,'verification_status',i.verification_status,
    'faculty',case when lookup is not null then coalesce((
      select jsonb_agg(jsonb_build_object('id',m.id,'full_name',coalesce(c.display_handle,'Faculty member'),'member_role',m.member_role,
        'assigned_subjects','[]'::jsonb))
        from public.institute_members m join public.profiles p on p.id=m.user_id
        left join public.creator_profiles c on c.user_id=m.user_id
        where m.institute_id=i.id and m.status='active' and m.member_role='institute_faculty'
          and p.account_status='active' and p.privacy_level='public'), '[]'::jsonb) else '[]'::jsonb end)
    from public.institutes i where (lookup is null or lookup=i.slug) and
      (i.verification_status='verified' or exists(select from public.institute_members m
        where m.user_id=uid and m.institute_id=i.id and m.status='active'));
end $$;

revoke all on function public.crow_request_deletion(text) from public, anon, authenticated;
grant execute on function public.crow_request_deletion(text) to authenticated;
revoke all on function public.crow_activate_creator(jsonb) from public, anon, authenticated;
grant execute on function public.crow_activate_creator(jsonb) to authenticated;
revoke all on function public.crow_creators(text) from public, anon, authenticated;
grant execute on function public.crow_creators(text) to authenticated;
revoke all on function public.crow_shared_tasks(text) from public, anon, authenticated;
grant execute on function public.crow_shared_tasks(text) to authenticated;
revoke all on function public.crow_invite(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.crow_invite(uuid,jsonb) to authenticated;
revoke all on function public.crow_create_institute(jsonb) from public, anon, authenticated;
grant execute on function public.crow_create_institute(jsonb) to authenticated;
revoke all on function public.crow_invitations() from public, anon, authenticated;
grant execute on function public.crow_invitations() to authenticated;
revoke all on function public.crow_accept(uuid) from public, anon, authenticated;
grant execute on function public.crow_accept(uuid) to authenticated;
revoke all on function public.crow_memberships() from public, anon, authenticated;
grant execute on function public.crow_memberships() to authenticated;
revoke all on function public.crow_dashboard(uuid) from public, anon, authenticated;
grant execute on function public.crow_dashboard(uuid) to authenticated;
revoke all on function public.crow_academies(text) from public, anon, authenticated;
grant execute on function public.crow_academies(text) to authenticated;
commit;
