-- Phase 4. Apply only after review and explicit hosted migration approval.
begin;
create table public.live_study_rooms (
  id uuid primary key default gen_random_uuid(), creator_id uuid not null references public.creator_profiles(user_id),
  title text not null check(char_length(title) between 3 and 140), description text not null default '' check(char_length(description)<=3000),
  exam text not null references public.exams(slug), subject text not null references public.subjects(slug),
  topic text not null check(char_length(topic) between 1 and 160), language text not null references public.languages(code),
  mode text not null check(mode in ('silent','concept','pyq','revision','discussion')),
  scheduled_at timestamptz, expected_minutes integer check(expected_minutes between 1 and 1440),
  thumbnail_url text check(thumbnail_url is null or (char_length(thumbnail_url)<=2048 and thumbnail_url ~ '^https://[^[:space:]]+$')),
  chat_enabled boolean not null, slow_seconds integer not null default 3 check(slow_seconds between 1 and 300),
  status text not null default 'scheduled' check(status in ('scheduled','starting','live','ending','ended','cancelled','failed')),
  started_at timestamptz, ended_at timestamptz, created_at timestamptz not null default now()
);
create unique index live_one_host on public.live_study_rooms(creator_id) where status in ('starting','live','ending');
create index live_discovery on public.live_study_rooms(status,scheduled_at,started_at desc);
create table crow_private.live_messages (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references public.live_study_rooms(id),
  user_id uuid not null references public.profiles(id), body text not null check(char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(), hidden boolean not null default false
);
create index live_messages_room on crow_private.live_messages(room_id,created_at desc);
create table crow_private.live_moderation (
  room_id uuid not null references public.live_study_rooms(id), user_id uuid not null references public.profiles(id),
  muted boolean not null default false, removed boolean not null default false, primary key(room_id,user_id)
);
create table crow_private.live_reports (
  message_id uuid not null references crow_private.live_messages(id), reporter_id uuid not null references public.profiles(id),
  reason text not null check(char_length(reason) between 1 and 500), created_at timestamptz not null default now(),
  primary key(message_id,reporter_id)
);
create table crow_private.live_requests (
  user_id uuid primary key references public.profiles(id), window_start timestamptz not null, count integer not null
);
create table crow_private.live_study_links (
  session_id uuid primary key references public.study_sessions(id), room_id uuid not null references public.live_study_rooms(id)
);
create table crow_private.live_presence (
  room_id uuid not null references public.live_study_rooms(id), user_id uuid not null references public.profiles(id),
  primary key(room_id,user_id)
);
create table crow_private.live_events (
  event_id text primary key, room_id uuid not null references public.live_study_rooms(id), event_time bigint not null, subject text not null
);
create index live_events_room on crow_private.live_events(room_id,event_time desc);
do $$ declare t text; begin
  foreach t in array array['public.live_study_rooms','crow_private.live_messages','crow_private.live_moderation',
    'crow_private.live_reports','crow_private.live_requests','crow_private.live_study_links','crow_private.live_presence','crow_private.live_events'] loop
    execute 'alter table '||t||' enable row level security';
    execute 'revoke all on '||t||' from public,anon,authenticated';
  end loop;
end $$;

create function crow_private.live_actor(uid uuid) returns void language plpgsql stable security definer set search_path='' as $$
begin
  if uid is null or not exists(select from public.profiles p join auth.users u on u.id=p.id
    where p.id=uid and p.account_status='active' and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())) then
    raise exception 'Account unavailable' using errcode='42501'; end if;
end $$;

create function public.crow_live_create(payload jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); result uuid; m text:=payload->>'mode'; begin
  perform pg_advisory_xact_lock(hashtextextended(u::text,4));
  if nullif(payload->>'scheduledAt','')::timestamptz < now()-interval '1 minute' then raise exception 'Invalid scheduled time'; end if;
  if (select count(*) from public.live_study_rooms where creator_id=u and created_at>now()-interval '24 hours')>=20 then
    raise exception 'Room limit reached'; end if;
  insert into public.live_study_rooms(creator_id,title,description,exam,subject,topic,language,mode,scheduled_at,
    expected_minutes,thumbnail_url,chat_enabled,slow_seconds)
  values(u,trim(payload->>'title'),coalesce(payload->>'description',''),payload->>'exam',payload->>'subject',
    trim(payload->>'topic'),payload->>'language',m,nullif(payload->>'scheduledAt','')::timestamptz,
    nullif(payload->>'expectedMinutes','')::integer,nullif(payload->>'thumbnailUrl',''),
    coalesce((payload->>'chatEnabled')::boolean,m<>'silent'),coalesce((payload->>'slowSeconds')::integer,3)) returning id into result;
  return result;
end $$;

create function public.crow_live_list(item_id uuid default null, own_only boolean default false)
returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
  return query select to_jsonb(r)||jsonb_build_object('handle',c.display_handle,'following',exists(
    select from public.briefing_follows f where f.learner_id=u and f.creator_id=r.creator_id))
    from public.live_study_rooms r join public.creator_profiles c on c.user_id=r.creator_id
    join public.profiles p on p.id=r.creator_id
    where p.account_status='active' and (item_id is null or r.id=item_id)
      and (case when own_only then r.creator_id=u else r.status in ('scheduled','live') or (item_id is not null and r.creator_id=u) end)
    order by (r.status='live') desc,r.scheduled_at nulls last,r.created_at desc limit 100;
end $$;

-- Only the trusted token broker and verified webhook may call this function.
create function public.crow_live_control(uid uuid, room_id uuid, action text, target uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.live_study_rooms; n integer; begin
  if action not in ('host_join','viewer_join','begin_end','finish_end','cancel','fail','host_connected','viewer_connected','host_left','viewer_left','room_finished','mute','remove') then
    raise exception 'Invalid action'; end if;
  if action not in ('host_connected','viewer_connected','host_left','viewer_left','room_finished','finish_end','fail') then perform crow_private.live_actor(uid); end if;
  select * into r from public.live_study_rooms where id=room_id for update;
  if not found then raise exception 'Room unavailable' using errcode='42501'; end if;
  if action in ('host_join','begin_end','cancel','mute','remove') and r.creator_id<>uid then
    raise exception 'Host access required' using errcode='42501'; end if;
  if action='host_join' then
    if not exists(select from public.user_roles where user_id=uid and role_code='individual_creator')
      or r.status not in ('scheduled','starting','live') then raise exception 'Host unavailable' using errcode='42501'; end if;
    if r.status='scheduled' then update public.live_study_rooms set status='starting' where id=r.id; end if;
  elsif action='viewer_join' then
    if r.status<>'live' or exists(select from crow_private.live_moderation m where m.room_id=r.id and m.user_id=uid and m.removed) then
      raise exception 'Viewer unavailable' using errcode='42501'; end if;
  elsif action='begin_end' then
    if r.status not in ('starting','live','ending') then raise exception 'Room unavailable'; end if;
    update public.live_study_rooms set status='ending' where id=r.id;
  elsif action='finish_end' then
    if r.status='ending' then update public.live_study_rooms set status='ended',ended_at=now() where id=r.id; end if;
  elsif action='cancel' then
    if r.status<>'scheduled' then raise exception 'Room unavailable'; end if;
    update public.live_study_rooms set status='cancelled',ended_at=now() where id=r.id;
  elsif action='host_connected' then
    perform crow_private.live_actor(target);
    if target is distinct from r.creator_id or r.status not in ('starting','live') then raise exception 'Invalid host'; end if;
    if r.status='starting' then update public.live_study_rooms set status='live',started_at=now() where id=r.id; end if;
    insert into crow_private.live_presence values(r.id,target) on conflict do nothing;
  elsif action='viewer_connected' then
    perform crow_private.live_actor(target);
    if r.status<>'live' or exists(select from crow_private.live_moderation m where m.room_id=r.id and m.user_id=target and m.removed)
      then raise exception 'Viewer unavailable'; end if;
    insert into crow_private.live_presence values(r.id,target) on conflict do nothing;
  elsif action='viewer_left' then
    delete from crow_private.live_presence p where p.room_id=r.id and p.user_id=target;
  elsif action in ('host_left','room_finished','fail') then
    if action='host_left' and target<>r.creator_id then raise exception 'Invalid host'; end if;
    if r.status in ('starting','live','ending') then update public.live_study_rooms set
      status=case when r.status='ending' or action='room_finished' then 'ended' else 'failed' end,ended_at=now() where id=r.id; end if;
    delete from crow_private.live_presence p where p.room_id=r.id;
  elsif action in ('mute','remove') then
    if r.status<>'live' or target is null or target=r.creator_id then raise exception 'Invalid participant'; end if;
    insert into crow_private.live_moderation(room_id,user_id,muted,removed) values(r.id,target,true,action='remove')
    on conflict on constraint live_moderation_pkey do update set muted=true,removed=crow_private.live_moderation.removed or excluded.removed;
    if action='remove' then delete from crow_private.live_presence p where p.room_id=r.id and p.user_id=target; end if;
  end if;
  if action in ('host_join','viewer_join') then
    insert into crow_private.live_requests(user_id,window_start,count) values(uid,date_trunc('minute',now()),1)
    on conflict(user_id) do update set window_start=excluded.window_start,
      count=case when crow_private.live_requests.window_start=excluded.window_start then crow_private.live_requests.count+1 else 1 end
    returning count into n;
    if n>20 then raise exception 'Join rate exceeded'; end if;
  end if;
  return jsonb_build_object('id',r.id,'creatorId',r.creator_id,'roomName','crow-live-'||r.id::text);
end $$;

-- Deduplicate signed webhook deliveries and ignore older lifecycle events.
create function public.crow_live_event(p_event_id text,p_event_time bigint,p_room_id uuid,p_action text,p_target uuid default null)
returns void language plpgsql security definer set search_path='' as $$
declare event_subject text:=case when p_action='room_finished' then 'room' else coalesce(p_target::text,'unknown') end;
begin
  if char_length(p_event_id) not between 1 and 120 or p_event_time<=0 or
    p_action not in ('host_connected','viewer_connected','host_left','viewer_left','room_finished') then raise exception 'Invalid event'; end if;
  perform 1 from public.live_study_rooms r where r.id=p_room_id for update;
  if not found then raise exception 'Room unavailable'; end if;
  if exists(select from crow_private.live_events e where e.event_id=p_event_id)
    or exists(select from crow_private.live_events e where e.room_id=p_room_id and e.subject=event_subject and e.event_time>p_event_time) then return; end if;
  perform public.crow_live_control(null,p_room_id,p_action,p_target);
  insert into crow_private.live_events values(p_event_id,p_room_id,p_event_time,event_subject);
end $$;

create function public.crow_live_chat(room_id uuid, action text, body text default '', message_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); r public.live_study_rooms; result jsonb; begin
  select * into r from public.live_study_rooms where id=room_id for update;
  if not found or r.status<>'live' or not r.chat_enabled or exists(select from crow_private.live_moderation m
    where m.room_id=r.id and m.user_id=u and m.removed) or not exists(select from crow_private.live_presence p
    where p.room_id=r.id and p.user_id=u) then raise exception 'Chat unavailable' using errcode='42501'; end if;
  if action='send' then
    if char_length(trim(body)) not between 1 and 1000 or exists(select from crow_private.live_moderation m where m.room_id=r.id and m.user_id=u and m.muted)
      or exists(select from crow_private.live_messages m where m.room_id=r.id and m.user_id=u and m.created_at>now()-make_interval(secs=>r.slow_seconds)) then
      raise exception 'Message blocked or slow mode active'; end if;
    insert into crow_private.live_messages(room_id,user_id,body) values(r.id,u,trim(body));
  elsif action='report' then
    if not exists(select from crow_private.live_messages m where m.id=message_id and m.room_id=r.id and not m.hidden) then raise exception 'Message unavailable'; end if;
    insert into crow_private.live_reports values(message_id,u,trim(body),now()) on conflict do nothing;
  elsif action='hide' then
    if r.creator_id<>u then raise exception 'Host required' using errcode='42501'; end if;
    update crow_private.live_messages m set hidden=true where m.id=message_id and m.room_id=r.id;
  elsif action<>'list' then raise exception 'Invalid action'; end if;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at),'[]') into result from
    (select m.id,m.user_id,m.body,m.created_at,c.display_handle from crow_private.live_messages m
      left join public.creator_profiles c on c.user_id=m.user_id where m.room_id=r.id and not m.hidden
      and m.created_at>now()-interval '7 days' order by m.created_at desc limit 100) x;
  return result;
end $$;

create function public.crow_live_study_start(room_id uuid, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); result jsonb; begin
  if not exists(select from public.live_study_rooms r join public.subjects s on s.slug=r.subject
    where r.id=room_id and r.status='live' and s.id=(payload->>'subjectId')::uuid) then
    raise exception 'Study room unavailable' using errcode='42501'; end if;
  result:=public.crow_study_transition('start',payload);
  insert into crow_private.live_study_links(session_id,room_id) values((result->>'id')::uuid,room_id);
  return result;
end $$;
create function public.crow_live_follow(creator_id uuid, following boolean) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
  if u=creator_id or not exists(select from public.creator_profiles c join public.profiles p on p.id=c.user_id
    where c.user_id=creator_id and p.account_status='active') then raise exception 'Creator unavailable' using errcode='42501'; end if;
  if following then insert into public.briefing_follows(learner_id,creator_id) values(u,creator_id) on conflict do nothing;
  else delete from public.briefing_follows f where f.learner_id=u and f.creator_id=crow_live_follow.creator_id; end if;
end $$;
create function public.crow_live_chat_settings(room_id uuid, enabled boolean, slow integer) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
  if slow not between 1 and 300 then raise exception 'Invalid slow mode'; end if;
  update public.live_study_rooms r set chat_enabled=enabled,slow_seconds=slow where r.id=room_id and r.creator_id=u
    and r.status in ('scheduled','live');
  if not found then raise exception 'Host required' using errcode='42501'; end if;
end $$;
revoke all on function crow_private.live_actor(uuid),public.crow_live_create(jsonb),public.crow_live_list(uuid,boolean),
  public.crow_live_control(uuid,uuid,text,uuid),public.crow_live_chat(uuid,text,text,uuid),
  public.crow_live_study_start(uuid,jsonb),public.crow_live_follow(uuid,boolean),public.crow_live_chat_settings(uuid,boolean,integer),
  public.crow_live_event(text,bigint,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.crow_live_create(jsonb),public.crow_live_list(uuid,boolean),public.crow_live_chat(uuid,text,text,uuid),
  public.crow_live_study_start(uuid,jsonb),public.crow_live_follow(uuid,boolean),
  public.crow_live_chat_settings(uuid,boolean,integer) to authenticated;
grant execute on function public.crow_live_control(uuid,uuid,text,uuid),public.crow_live_event(text,bigint,uuid,text,uuid) to service_role;
commit;
