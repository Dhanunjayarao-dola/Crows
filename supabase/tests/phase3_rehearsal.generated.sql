-- ROLLBACK ONLY. Review before use.
begin;
set local lock_timeout='3s';
set local statement_timeout='60s';
-- Phase 3. Apply only after separate approval and rollback-only rehearsal.
create table public.daily_briefings (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.creator_profiles(user_id),
  title text not null check (char_length(title) between 3 and 140),
  description text not null default '' check (char_length(description)<=3000),
  category text not null check (category in ('preparation','trick','concept','pyq','announcement','current-affairs','revision','strategy','creator-update')),
  exam text not null references public.exams(slug),
  subject text not null references public.subjects(slug),
  topic text not null check (char_length(topic) between 1 and 160),
  language text not null references public.languages(code),
  source_url text check (source_url is null or source_url ~ '^https://[^[:space:]]+$'),
  source_date date, deadline date,
  status text not null default 'draft' check (status in ('draft','processing','ready','published','removed','rejected')),
  duration_seconds integer check (duration_seconds between 1 and 120),
  media_key text, thumbnail_key text, captions_key text, upload_key text, upload_ready boolean not null default false,
  captions_text text check (char_length(captions_text)<=30000),
  lease_token uuid, lease_until timestamptz,
  official_verified boolean not null default false,
  created_at timestamptz not null default now(), published_at timestamptz,
  updated_at timestamptz not null default now(),
  check (not official_verified or (source_url is not null and source_date is not null)),
  check (status <> 'published' or (media_key is not null and thumbnail_key is not null and duration_seconds is not null and published_at is not null))
);
create index briefing_discovery_idx on public.daily_briefings(status,exam,subject,published_at desc,id);
create index briefing_creator_idx on public.daily_briefings(creator_id,created_at desc);
create table public.briefing_follows (
  learner_id uuid not null references public.profiles(id),
  creator_id uuid not null references public.creator_profiles(user_id),
  created_at timestamptz not null default now(),
  primary key(learner_id,creator_id), check (learner_id<>creator_id)
);
create table public.briefing_saves (
  learner_id uuid not null references public.profiles(id),
  briefing_id uuid not null references public.daily_briefings(id),
  created_at timestamptz not null default now(), primary key(learner_id,briefing_id)
);
create table public.briefing_reach (
  learner_id uuid not null references public.profiles(id),
  briefing_id uuid not null references public.daily_briefings(id),
  created_at timestamptz not null default now(), primary key(learner_id,briefing_id)
);
create table public.briefing_feedback (
  learner_id uuid not null references public.profiles(id),
  briefing_id uuid not null references public.daily_briefings(id),
  created_at timestamptz not null default now(), primary key(learner_id,briefing_id)
);
create table public.briefing_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id),
  briefing_id uuid not null references public.daily_briefings(id),
  reason text not null check(reason in ('copyright','misleading','other')),
  details text not null default '' check(char_length(details)<=2000),
  status text not null default 'open' check(status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now(), unique(reporter_id,briefing_id)
);
create index briefing_saves_item_idx on public.briefing_saves(briefing_id);
create index briefing_reach_item_idx on public.briefing_reach(briefing_id);
create index briefing_feedback_item_idx on public.briefing_feedback(briefing_id);
create table crow_private.briefing_upload_attempts (
  creator_id uuid not null references public.profiles(id),
  attempted_at timestamptz not null default now()
);
create index briefing_upload_attempts_idx on crow_private.briefing_upload_attempts(creator_id,attempted_at);
alter table crow_private.briefing_upload_attempts enable row level security;
revoke all on crow_private.briefing_upload_attempts from public,anon,authenticated;
do $$ declare t text; begin
  foreach t in array array['daily_briefings','briefing_follows','briefing_saves','briefing_reach','briefing_feedback','briefing_reports'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
  end loop;
end $$;
-- No direct client table access. Functions below expose bounded projections.
create function crow_private.briefing_creator() returns uuid language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
  if not exists(select from public.creator_profiles c join public.user_roles r on r.user_id=c.user_id
    where c.user_id=u and r.role_code='individual_creator') then
    raise exception 'Creator access required' using errcode='42501'; end if;
  return u;
end $$;
create function public.crow_briefings(exam_filter text default null, subject_filter text default null,
  language_filter text default null, category_filter text default null, topic_filter text default null,
  own_only boolean default false, saved_only boolean default false, item_id uuid default null, handle_filter text default null)
returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
  return query select jsonb_build_object('id',b.id,'creator_id',b.creator_id,'handle',c.display_handle,
    'title',b.title,'description',b.description,'category',b.category,'exam',b.exam,'subject',b.subject,
    'topic',b.topic,'language',b.language,'source_url',b.source_url,'source_date',b.source_date,
    'deadline',b.deadline,'status',b.status,'duration_seconds',b.duration_seconds,
    'official_verified',b.official_verified,'published_at',b.published_at,
    'captions_text',case when own_only and b.creator_id=u then b.captions_text end,
    'saved',exists(select from public.briefing_saves s where s.learner_id=u and s.briefing_id=b.id),
    'following',exists(select from public.briefing_follows f where f.learner_id=u and f.creator_id=b.creator_id),
    'helpful',exists(select from public.briefing_feedback f where f.learner_id=u and f.briefing_id=b.id))
  from public.daily_briefings b join public.creator_profiles c on c.user_id=b.creator_id
    join public.profiles p on p.id=b.creator_id
  where p.account_status='active' and (b.status='published' or (own_only and b.creator_id=u))
    and (not own_only or b.creator_id=u)
    and (not saved_only or (b.status='published' and exists(select from public.briefing_saves s where s.learner_id=u and s.briefing_id=b.id)))
    and (exam_filter is null or b.exam=exam_filter) and (subject_filter is null or b.subject=subject_filter)
    and (language_filter is null or b.language=language_filter) and (category_filter is null or b.category=category_filter)
    and (topic_filter is null or b.topic ilike '%'||left(topic_filter,100)||'%')
    and (item_id is null or b.id=item_id)
    and (handle_filter is null or c.display_handle=handle_filter)
  order by b.published_at desc nulls last,b.created_at desc limit 100;
end $$;
create function public.crow_briefing_draft(payload jsonb, item_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); result uuid; begin
  if item_id is null then
    perform pg_advisory_xact_lock(hashtextextended(u::text,0));
    if (select count(*) from public.daily_briefings where creator_id=u and created_at>now()-interval '24 hours')>=30 then
      raise exception 'Daily draft limit reached'; end if;
    insert into public.daily_briefings(creator_id,title,description,category,exam,subject,topic,language,source_url,source_date,deadline,captions_text)
    values(u,payload->>'title',coalesce(payload->>'description',''),payload->>'category',payload->>'exam',payload->>'subject',
      payload->>'topic',payload->>'language',nullif(payload->>'source_url',''),nullif(payload->>'source_date','')::date,nullif(payload->>'deadline','')::date,nullif(payload->>'captions_text',''))
    returning id into result;
  else
    update public.daily_briefings set title=payload->>'title',description=coalesce(payload->>'description',''),
      category=payload->>'category',exam=payload->>'exam',subject=payload->>'subject',topic=payload->>'topic',
      language=payload->>'language',source_url=nullif(payload->>'source_url',''),source_date=nullif(payload->>'source_date','')::date,
      deadline=nullif(payload->>'deadline','')::date,captions_text=nullif(payload->>'captions_text',''),official_verified=false,updated_at=now()
    where id=item_id and creator_id=u and status in ('draft','ready','published') returning id into result;
    if result is null then raise exception 'Draft unavailable' using errcode='42501'; end if;
  end if;
  return result;
end $$;
create function public.crow_briefing_action(item_id uuid, action text, value boolean default true, detail text default '')
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); b public.daily_briefings; begin
  select * into b from public.daily_briefings where id=item_id for update;
  if not found then raise exception 'Unavailable' using errcode='42501'; end if;
  if action in ('publish','remove','reset') then
    if crow_private.briefing_creator()<>b.creator_id then raise exception 'Denied' using errcode='42501'; end if;
    if action='publish' then
      if b.status<>'ready' then raise exception 'Video not ready'; end if;
      update public.daily_briefings set status='published',published_at=now(),updated_at=now() where id=item_id;
    elsif action='reset' then
      if b.status not in ('processing','rejected') then raise exception 'Reset unavailable'; end if;
      update public.daily_briefings set status='draft',upload_key=null,upload_ready=false,lease_token=null,lease_until=null,updated_at=now() where id=item_id;
    else update public.daily_briefings set status='removed',updated_at=now() where id=item_id; end if;
    return;
  end if;
  if b.status<>'published' or not exists(select from public.profiles where id=b.creator_id and account_status='active')
    then raise exception 'Unavailable' using errcode='42501'; end if;
  if action='follow' then
    if u=b.creator_id then raise exception 'Self follow denied'; end if;
    if value then insert into public.briefing_follows values(u,b.creator_id,now()) on conflict do nothing;
    else delete from public.briefing_follows where learner_id=u and creator_id=b.creator_id; end if;
  elsif action='save' then
    if value then insert into public.briefing_saves values(u,item_id,now()) on conflict do nothing;
    else delete from public.briefing_saves where learner_id=u and briefing_id=item_id; end if;
  elsif action='reach' then
    if u<>b.creator_id and detail ~ '^[0-9]{1,3}$' and detail::integer between least(10,b.duration_seconds) and b.duration_seconds then
      insert into public.briefing_reach values(u,item_id,now()) on conflict do nothing;
    end if;
  elsif action='helpful' then
    if u=b.creator_id then raise exception 'Self feedback denied'; end if;
    if value then insert into public.briefing_feedback values(u,item_id,now()) on conflict do nothing;
    else delete from public.briefing_feedback where learner_id=u and briefing_id=item_id; end if;
  elsif action='report' then
    insert into public.briefing_reports(reporter_id,briefing_id,reason,details)
      values(u,item_id,split_part(detail,':',1),substring(detail from position(':' in detail)+1))
      on conflict(reporter_id,briefing_id) do nothing;
  else raise exception 'Unknown action'; end if;
end $$;
create function public.crow_briefing_media(item_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); result jsonb; begin
  select jsonb_build_object('media_key',b.media_key,'thumbnail_key',b.thumbnail_key,'captions_key',b.captions_key)
    into result from public.daily_briefings b join public.profiles p on p.id=b.creator_id
    where b.id=item_id and p.account_status='active' and (b.status='published' or b.creator_id=u);
  if result is null then raise exception 'Unavailable' using errcode='42501'; end if;
  return result;
end $$;
create function public.crow_briefing_upload(item_id uuid) returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); k text; begin
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  if (select count(*) from crow_private.briefing_upload_attempts where creator_id=u and attempted_at>now()-interval '24 hours')>=10 then
    raise exception 'Daily upload limit reached'; end if;
  k:='incoming/'||u||'/'||item_id||'/'||gen_random_uuid();
  update public.daily_briefings set status='processing',upload_key=k,upload_ready=false,lease_token=null,lease_until=null,updated_at=now()
    where id=item_id and creator_id=u and status in ('draft','rejected');
  if not found then raise exception 'Upload unavailable' using errcode='42501'; end if;
  insert into crow_private.briefing_upload_attempts(creator_id) values(u);
  return k;
end $$;
create function public.crow_briefing_uploaded(item_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); begin
  update public.daily_briefings set upload_ready=true where id=item_id and creator_id=u and status='processing';
  if not found then raise exception 'Upload unavailable' using errcode='42501'; end if;
end $$;
-- Worker-only lease prevents two processors from publishing conflicting outputs.
create function public.crow_briefing_claim() returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; begin
  update public.daily_briefings set lease_token=gen_random_uuid(),lease_until=now()+interval '10 minutes'
  where id=(select id from public.daily_briefings where status='processing' and upload_ready and upload_key is not null
    and (lease_until is null or lease_until<now()) order by created_at for update skip locked limit 1)
  returning jsonb_build_object('id',id,'upload_key',upload_key,'captions_text',captions_text,'lease_token',lease_token) into result;
  return result;
end $$;
create function public.crow_briefing_finish(item_id uuid, token uuid, seconds integer, prefix text, captions boolean, success boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.daily_briefings set status=case when success then 'ready' else 'rejected' end,
    duration_seconds=case when success then seconds end,
    media_key=case when success then prefix||'/video.mp4' end,
    thumbnail_key=case when success then prefix||'/poster.jpg' end,
    captions_key=case when success and captions then prefix||'/captions.vtt' end,
    lease_token=null,lease_until=null,updated_at=now()
  where id=item_id and status='processing' and lease_token=token
    and (not success or (seconds between 1 and 120 and prefix='processed/'||item_id||'/'||token));
  return found;
end $$;
create function public.crow_briefing_moderate(report_id uuid, decision text, verify_notice boolean default false, item_id uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
  if not exists(select from public.user_roles where user_id=u and role_code='platform_admin') then
    raise exception 'Moderator access required' using errcode='42501'; end if;
  if report_id is not null then
    if decision not in ('resolved','dismissed','remove') then raise exception 'Invalid decision'; end if;
    if decision='remove' then
      update public.daily_briefings set status='removed',updated_at=now()
        where id=(select briefing_id from public.briefing_reports where id=report_id);
    end if;
    update public.briefing_reports set status=case when decision='dismissed' then 'dismissed' else 'resolved' end where id=report_id;
  end if;
  if verify_notice and item_id is not null then
    update public.daily_briefings set official_verified=true,updated_at=now()
      where id=item_id and category='announcement' and source_url is not null and source_date is not null;
    if not found then raise exception 'Source and date required'; end if;
  end if;
end $$;
create function public.crow_briefing_reports() returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
  if not exists(select from public.user_roles where user_id=u and role_code='platform_admin') then
    raise exception 'Moderator access required' using errcode='42501'; end if;
  return query select jsonb_build_object('id',r.id,'briefing_id',r.briefing_id,'title',b.title,'reason',r.reason,'details',r.details)
    from public.briefing_reports r join public.daily_briefings b on b.id=r.briefing_id where r.status='open' order by r.created_at limit 100;
end $$;
create function public.crow_briefing_impact() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); begin
  return jsonb_build_object(
    'published',(select count(*) from public.daily_briefings where creator_id=u and status='published'),
    'concepts',(select count(distinct (subject,topic)) from public.daily_briefings where creator_id=u and status='published'),
    'learners',(select count(distinct r.learner_id) from public.briefing_reach r join public.daily_briefings b on b.id=r.briefing_id where b.creator_id=u and b.status='published' and r.learner_id<>u),
    'savers',(select count(distinct s.learner_id) from public.briefing_saves s join public.daily_briefings b on b.id=s.briefing_id where b.creator_id=u and b.status='published' and s.learner_id<>u),
    'helpful',(select count(*) from public.briefing_feedback f join public.daily_briefings b on b.id=f.briefing_id where b.creator_id=u and b.status='published' and f.learner_id<>u),
    'followers',(select count(*) from public.briefing_follows where creator_id=u));
end $$;
create function public.crow_public_impact(handle text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); c uuid; result jsonb; begin
  select cp.user_id into c from public.creator_profiles cp join public.profiles p on p.id=cp.user_id
    where cp.display_handle=handle and p.account_status='active';
  if c is null then return null; end if;
  select jsonb_build_object('published',count(*),'concepts',count(distinct (subject,topic)))
    into result from public.daily_briefings where creator_id=c and status='published';
  return result;
end $$;
revoke all on function crow_private.briefing_creator() from public,anon,authenticated;
revoke all on function public.crow_public_impact(text) from public,anon,authenticated;
grant execute on function public.crow_public_impact(text) to authenticated;
revoke all on function public.crow_briefing_uploaded(uuid) from public,anon,authenticated;
grant execute on function public.crow_briefing_uploaded(uuid) to authenticated;
revoke all on function public.crow_briefing_claim(),public.crow_briefing_finish(uuid,uuid,integer,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.crow_briefing_claim(),public.crow_briefing_finish(uuid,uuid,integer,text,boolean,boolean) to service_role;
revoke all on function public.crow_briefing_moderate(uuid,text,boolean,uuid),public.crow_briefing_reports() from public,anon,authenticated;
grant execute on function public.crow_briefing_moderate(uuid,text,boolean,uuid),public.crow_briefing_reports() to authenticated;
revoke all on function public.crow_briefings(text,text,text,text,text,boolean,boolean,uuid,text),
  public.crow_briefing_draft(jsonb,uuid), public.crow_briefing_action(uuid,text,boolean,text),
  public.crow_briefing_media(uuid), public.crow_briefing_upload(uuid), public.crow_briefing_impact() from public,anon,authenticated;
grant execute on function public.crow_briefings(text,text,text,text,text,boolean,boolean,uuid,text),
  public.crow_briefing_draft(jsonb,uuid), public.crow_briefing_action(uuid,text,boolean,text),
  public.crow_briefing_media(uuid), public.crow_briefing_upload(uuid), public.crow_briefing_impact() to authenticated;
grant select,update on public.daily_briefings to service_role;

-- Append inside the rollback-only 005 rehearsal. Never execute independently.
do $$
declare t text; f text;
begin
  foreach t in array array['daily_briefings','briefing_follows','briefing_saves','briefing_reach','briefing_feedback','briefing_reports'] loop
    if not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass) then
      raise exception 'RLS missing on %',t; end if;
    if has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE') or
       has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE') then
      raise exception 'Unexpected direct client grant on %',t; end if;
  end loop;
  foreach f in array array['public.crow_briefing_claim()','public.crow_briefing_finish(uuid,uuid,integer,text,boolean,boolean)'] loop
    if has_function_privilege('anon',f,'EXECUTE') or has_function_privilege('authenticated',f,'EXECUTE') then
      raise exception 'Worker function exposed: %',f; end if;
  end loop;
  if has_function_privilege('anon','public.crow_briefings(text,text,text,text,text,boolean,boolean,uuid,text)','EXECUTE') then
    raise exception 'Anonymous discovery exposed'; end if;
  if not has_function_privilege('authenticated','public.crow_briefings(text,text,text,text,text,boolean,boolean,uuid,text)','EXECUTE') then
    raise exception 'Authenticated discovery unavailable'; end if;
  if exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'crow_briefing%' and p.prosecdef
      and not coalesce(p.proconfig,'{}') @> array['search_path=""']) then
    raise exception 'Review SECURITY DEFINER search paths'; end if;
end $$;
-- Success is structural only. Role/ownership and HTTP tests require separate fixtures.
select 'Phase 3 structural checks passed; verify rollback separately' as result;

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

rollback;
