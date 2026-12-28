-- ROLLBACK ONLY. Never select fragments.
begin;
set local lock_timeout='3s';
set local statement_timeout='60s';
do $$ begin
  if current_user <> 'postgres' or auth.uid() is not null then raise exception 'Clean postgres session required'; end if;
  if (select array_agg(version order by version) from supabase_migrations.schema_migrations)
    is distinct from array['001','002','003']::text[] then raise exception 'Unexpected migration history'; end if;
  if to_regclass('public.study_sessions') is not null or exists(select from storage.buckets where id='crow-study-pdfs')
    or exists(select from auth.users where id in ('7c440000-0000-4000-8000-000000000001',
      '7c440000-0000-4000-8000-000000000002') or email in ('crow-bg-a@example.invalid','crow-bg-b@example.invalid'))
    or exists(select from public.creator_profiles where display_handle='crow-bg-7c44-a') then
    raise exception 'Object or fixture collision'; end if;
  if (select md5(string_agg(e.evtname||'|'||coalesce(concat_ws('|',e.evtevent,e.evtenabled,
    e.evttags::text,pg_get_userbyid(e.evtowner),pg_get_functiondef(e.evtfoid)),''),
    E'\n' order by e.evtname)) from pg_event_trigger e) is distinct from '2feb84c8164aa60a21b5a170005f02ac' then
    raise exception 'Event triggers changed'; end if;
end $$;

-- Phase 2B–2F. Additive, transactional. Review and authorize before hosted application.

set local lock_timeout='3s';
set local statement_timeout='60s';

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  subject_id uuid not null references public.subjects(id),
  topic_id uuid references public.canonical_topics(id),
  task_id uuid references public.preparation_tasks(id),
  document_id uuid,
  state text not null check (state in ('running','paused','saved')),
  version integer not null default 1 check (version>0),
  zone text not null default 'Asia/Kolkata' check (zone='Asia/Kolkata'),
  created_at timestamptz not null default now(),
  saved_at timestamptz,
  check ((state='saved')=(saved_at is not null))
);
create unique index study_one_open on public.study_sessions(user_id) where state <> 'saved';
create index study_owner_time on public.study_sessions(user_id,created_at);
create table public.study_intervals (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.study_sessions(id),
  sequence integer not null check (sequence>0),
  started_at timestamptz not null,
  ended_at timestamptz,
  unique(session_id,sequence),
  check (ended_at is null or ended_at>=started_at)
);
create unique index study_one_open_interval on public.study_intervals(session_id) where ended_at is null;
create table public.preparation_diary (
  user_id uuid not null references public.profiles(id),
  day date not null,
  note text not null default '' check (length(note)<=10000),
  updated_at timestamptz not null default now(),
  primary key(user_id,day)
);
create table public.study_manual_entries (
  id uuid primary key,
  user_id uuid not null references public.profiles(id),
  subject_id uuid not null references public.subjects(id),
  day date not null,
  minutes integer not null check (minutes between 1 and 1440),
  created_at timestamptz not null default now()
);
create index study_manual_owner_day on public.study_manual_entries(user_id,day);
create table public.study_documents (
  id uuid primary key,
  user_id uuid not null references public.profiles(id),
  title text not null check (length(btrim(title)) between 1 and 200),
  object_key text not null unique,
  byte_size integer not null check (byte_size between 1 and 20971520),
  folder text not null default '' check (length(folder)<=100),
  created_at timestamptz not null default now(),
  unique(user_id,id),
  check (object_key=user_id::text||'/'||id::text||'.pdf')
);
alter table public.study_sessions add constraint study_document_owner
  foreign key(user_id,document_id) references public.study_documents(user_id,id);
create table public.document_progress (
  user_id uuid not null, document_id uuid not null, page integer not null check(page>0),
  primary key(user_id,document_id),
  foreign key(user_id,document_id) references public.study_documents(user_id,id)
);
create table public.document_marks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, document_id uuid not null, page integer not null check(page>0),
  kind text not null check(kind in ('bookmark','highlight','annotation')),
  text text not null default '' check(length(text)<=4000),
  rect jsonb,
  created_at timestamptz not null default now(),
  foreign key(user_id,document_id) references public.study_documents(user_id,id)
);
create index document_marks_page on public.document_marks(user_id,document_id,page);
create table public.preparation_share_settings (
  user_id uuid primary key references public.creator_profiles(user_id),
  enabled boolean not null default false,
  show_duration boolean not null default false,
  show_progress boolean not null default false,
  show_streaks boolean not null default false
);
create table public.preparation_share_days (
  user_id uuid not null references public.preparation_share_settings(user_id),
  day date not null,
  primary key(user_id,day)
);
create table public.preparation_share_tasks (
  user_id uuid not null references public.preparation_share_settings(user_id),
  task_id uuid not null references public.preparation_tasks(id),
  primary key(user_id,task_id)
);
create table public.preparation_share_topics (
  user_id uuid not null references public.preparation_share_settings(user_id),
  topic_id uuid not null references public.canonical_topics(id),
  primary key(user_id,topic_id)
);

-- Only owner reads are exposed on the ledger. Transitions use the RPC below.
do $$
declare t text;
begin
  foreach t in array array['study_sessions','study_intervals','preparation_diary',
    'study_documents','study_manual_entries','document_progress','document_marks','preparation_share_settings',
    'preparation_share_days','preparation_share_tasks','preparation_share_topics'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    if t <> 'study_intervals' then
      execute format('create policy owner_read on public.%I for select to authenticated using (user_id=(select crow_private.actor()))',t);
    end if;
  end loop;
end $$;

-- The legacy endpoint must obey the new consent boundary too. A historical
-- is_public flag alone does not authorize exposure through either endpoint.
create or replace function public.crow_shared_tasks(handle text)
returns table(id uuid,title text,exam_slug text,subject_slug text,task_date date,status text)
language plpgsql stable security definer set search_path='' as $$
begin
  perform crow_private.actor();
  return query select t.id,t.title,t.exam_slug,t.subject_slug,t.task_date,t.status
    from public.preparation_share_tasks x
    join public.preparation_share_settings s on s.user_id=x.user_id and s.enabled
    join public.preparation_tasks t on t.id=x.task_id and t.user_id=x.user_id
    join public.creator_profiles c on c.user_id=t.user_id
    join public.profiles p on p.id=t.user_id
    where c.display_handle=handle and p.account_status='active' and c.preparation_mode='public'
      and t.task_date <= (now() at time zone 'Asia/Kolkata')::date
    order by t.task_date desc;
end $$;

-- Split active intervals at Indian midnight for daily totals. Legacy manual minutes
-- remain separate from timer intervals and are never converted into invented times.
create function crow_private.shared_study_metrics(uid uuid, duration boolean, progress boolean, streaks boolean)
returns jsonb language sql stable security definer set search_path='' as $$
  with slices as (
    select d::date as day,s.subject_id,
      extract(epoch from least(i.ended_at,((d::date+1)::timestamp at time zone 'Asia/Kolkata'))
        - greatest(i.started_at,(d::date::timestamp at time zone 'Asia/Kolkata'))) seconds
    from public.study_intervals i join public.study_sessions s on s.id=i.session_id
    cross join lateral generate_series((i.started_at at time zone 'Asia/Kolkata')::date::timestamp,
      (i.ended_at at time zone 'Asia/Kolkata')::date::timestamp,interval '1 day') d
    where s.user_id=uid and s.state='saved' and i.ended_at is not null
    union all
    select t.task_date,sub.id,t.recorded_minutes*60::numeric from public.preparation_tasks t
    left join public.subjects sub on sub.slug=t.subject_slug where t.user_id=uid and t.recorded_minutes>0
    union all
    select m.day,m.subject_id,m.minutes*60::numeric from public.study_manual_entries m where m.user_id=uid
  ), days as (select distinct day from slices where seconds>0 and day<=(now() at time zone 'Asia/Kolkata')::date),
  islands as (select day,day-(row_number() over(order by day))::integer grp from days),
  runs as (select max(day) last_day,count(*) n from islands group by grp)
  select jsonb_build_object(
    'duration',case when duration then jsonb_build_object('seconds',coalesce((select sum(seconds) from slices),0),
      'byDay',coalesce((select jsonb_agg(jsonb_build_object('day',day,'seconds',seconds) order by day)
        from (select day,sum(seconds) seconds from slices where seconds>0 group by day) q),'[]'::jsonb),
      'bySubject',coalesce((select jsonb_agg(jsonb_build_object('subjectId',subject_id,'seconds',seconds,
        'name',(select name from public.subjects where id=subject_id)))
        from (select subject_id,sum(seconds) seconds from slices where seconds>0 group by subject_id) q),'[]'::jsonb)) end,
    'progress',case when progress then jsonb_build_object(
      'foundations',(select count(*) from public.topic_progress where user_id=uid and state in ('studied','practiced','revised')),
      'practiced',(select count(*) from public.syllabus_item_progress where user_id=uid and state in ('practiced','revised')),
      'revised',(select count(*) from public.syllabus_item_progress where user_id=uid and state='revised'),
      'syllabuses',coalesce((select jsonb_agg(jsonb_build_object('exam',exam,'subject',subject,
        'total',total,'studied',studied,'practiced',practiced,'revised',revised) order by exam,subject)
        from (
          select e.name exam,sub.name subject,count(i.id) total,
            count(i.id) filter(where p.state in ('studied','practiced','revised')) studied,
            count(i.id) filter(where p.state in ('practiced','revised')) practiced,
            count(i.id) filter(where p.state='revised') revised
          from public.syllabuses s join public.exams e on e.id=s.exam_id
          join public.subjects sub on sub.id=s.subject_id join public.syllabus_items i on i.syllabus_id=s.id
          left join public.syllabus_item_progress p on p.syllabus_item_id=i.id and p.user_id=uid
          where s.review_status='verified' and s.is_active
            and not exists(select from public.syllabus_items child where child.parent_id=i.id)
          group by e.name,sub.name having count(p.user_id)>0
        ) q),'[]'::jsonb)) end,
    'streaks',case when streaks then jsonb_build_object('days',(select count(*) from days),
      'longest',coalesce((select max(n) from runs),0),
      'current',coalesce((select n from runs where last_day >= (now() at time zone 'Asia/Kolkata')::date-1
        and last_day <= (now() at time zone 'Asia/Kolkata')::date order by last_day desc limit 1),0)) end
  )
$$;
create function public.crow_study_metrics() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid := crow_private.actor();
begin return crow_private.shared_study_metrics(uid,true,true,true); end $$;

-- Bucket is private. Reject a name collision rather than adopting an existing bucket.
do $$ begin
  if exists(select from storage.buckets where id='crow-study-pdfs') then
    raise exception 'Storage bucket already exists; review before applying 004'; end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('crow-study-pdfs','crow-study-pdfs',false,20971520,array['application/pdf']);
create function public.crow_storage_owner(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select coalesce(auth.uid()::text=split_part(object_name,'/',1)
    and object_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]pdf$'
    and exists(select from public.profiles where id=auth.uid() and account_status='active'),false)
$$;
-- Restrictive guard also applies if another permissive storage policy exists.
create policy crow_pdf_guard on storage.objects as restrictive for all to public
  using (bucket_id <> 'crow-study-pdfs' or public.crow_storage_owner(name))
  with check (bucket_id <> 'crow-study-pdfs' or public.crow_storage_owner(name));
create policy crow_pdf_read on storage.objects for select to authenticated
  using (bucket_id='crow-study-pdfs' and public.crow_storage_owner(name));
create policy crow_pdf_insert on storage.objects for insert to authenticated
  with check (bucket_id='crow-study-pdfs' and public.crow_storage_owner(name));
create policy crow_pdf_delete on storage.objects for delete to authenticated
  using (bucket_id='crow-study-pdfs' and public.crow_storage_owner(name));

create policy interval_read on public.study_intervals for select to authenticated using (
  exists(select from public.study_sessions s where s.id=session_id and s.user_id=(select crow_private.actor()))
);

-- One atomic transition per request. Long abandoned intervals credit at most four hours.
create function public.crow_study_transition(action text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := crow_private.actor(); sid uuid := (payload->>'sessionId')::uuid;
  sub uuid := (payload->>'subjectId')::uuid; topic uuid := (payload->>'topicId')::uuid;
  task uuid := (payload->>'taskId')::uuid; doc uuid := (payload->>'documentId')::uuid;
  s public.study_sessions%rowtype; ts timestamptz; seq integer;
begin
  -- Serialize starts even when no session row exists.
  perform pg_advisory_xact_lock(hashtextextended(uid::text,420));
  ts := clock_timestamp();
  if action='start' then
    if not exists(select from public.subjects where id=sub and is_active) then
      raise exception 'Invalid subject' using errcode='22023'; end if;
    if topic is not null and not exists(select from public.canonical_topics where id=topic and subject_id=sub
      and ((owner_id is null and provenance='verified') or owner_id=uid)) then
      raise exception 'Topic unavailable' using errcode='42501'; end if;
    if task is not null and not exists(select from public.preparation_tasks t join public.subjects x on x.slug=t.subject_slug
      where t.id=task and t.user_id=uid and x.id=sub and t.schedule_state='active') then
      raise exception 'Task unavailable' using errcode='42501'; end if;
    if doc is not null and not exists(select from public.study_documents where id=doc and user_id=uid) then
      raise exception 'Document unavailable' using errcode='42501'; end if;
    if exists(select from public.study_sessions where user_id=uid and state<>'saved') then
      raise exception 'A study session is already open' using errcode='40001'; end if;
    insert into public.study_sessions(user_id,subject_id,topic_id,task_id,document_id,state,created_at)
      values(uid,sub,topic,task,doc,'running',ts) returning * into s;
    insert into public.study_intervals(session_id,sequence,started_at) values(s.id,1,ts);
  else
    select * into s from public.study_sessions where id=sid and user_id=uid for update;
    if not found then raise exception 'Session unavailable' using errcode='42501'; end if;
    if s.version is distinct from (payload->>'version')::integer then
      raise exception 'Session changed; reload' using errcode='40001'; end if;
    if action='pause' and s.state='running' or action='save' and s.state in ('running','paused') then
      if s.state='running' then
        update public.study_intervals set ended_at=greatest(started_at,least(ts,started_at+interval '4 hours'))
          where session_id=s.id and ended_at is null;
      end if;
      update public.study_sessions set state=case when action='save' then 'saved' else 'paused' end,
        saved_at=case when action='save' then ts else null end,version=version+1 where id=s.id returning * into s;
    elsif action='resume' and s.state='paused' then
      select coalesce(max(sequence),0)+1 into seq from public.study_intervals where session_id=s.id;
      insert into public.study_intervals(session_id,sequence,started_at) values(s.id,seq,ts);
      update public.study_sessions set state='running',version=version+1 where id=s.id returning * into s;
    else raise exception 'Invalid session transition' using errcode='22023'; end if;
  end if;
  return jsonb_build_object('id',s.id,'serverTime',ts);
end $$;

create function public.crow_study_snapshot()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid := crow_private.actor();
begin
  return jsonb_build_object(
    'serverTime',now(),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s) order by created_at) from public.study_sessions s where user_id=uid),'[]'::jsonb),
    'intervals',coalesce((select jsonb_agg(to_jsonb(i) order by session_id,sequence) from public.study_intervals i
      join public.study_sessions s on s.id=i.session_id where s.user_id=uid),'[]'::jsonb),
    'manual',coalesce((select jsonb_agg(to_jsonb(m)) from public.study_manual_entries m where user_id=uid),'[]'::jsonb),
    'diary',coalesce((select jsonb_agg(to_jsonb(d)) from public.preparation_diary d where user_id=uid),'[]'::jsonb),
    'documents',coalesce((select jsonb_agg(to_jsonb(d)) from public.study_documents d where user_id=uid),'[]'::jsonb),
    'reading',coalesce((select jsonb_agg(to_jsonb(d)) from public.document_progress d where user_id=uid),'[]'::jsonb),
    'marks',coalesce((select jsonb_agg(to_jsonb(d)) from public.document_marks d where user_id=uid),'[]'::jsonb),
    'share',coalesce((select to_jsonb(s) from public.preparation_share_settings s where user_id=uid),'{}'::jsonb),
    'shareDays',coalesce((select jsonb_agg(day) from public.preparation_share_days where user_id=uid),'[]'::jsonb),
    'shareTasks',coalesce((select jsonb_agg(task_id) from public.preparation_share_tasks where user_id=uid),'[]'::jsonb),
    'shareTopics',coalesce((select jsonb_agg(topic_id) from public.preparation_share_topics where user_id=uid),'[]'::jsonb)
  );
end $$;

create function public.crow_study_change(action text,payload jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid := crow_private.actor(); doc uuid := (payload->>'documentId')::uuid;
  item uuid; d date; k text;
begin
  if action='diary' then
    insert into public.preparation_diary(user_id,day,note) values(uid,(payload->>'day')::date,coalesce(payload->>'note',''))
      on conflict(user_id,day) do update set note=excluded.note,updated_at=now();
  elsif action='manual' then
    if (payload->>'day')::date > (now() at time zone 'Asia/Kolkata')::date
      or not exists(select from public.subjects where id=(payload->>'subjectId')::uuid and is_active) then
      raise exception 'Subject unavailable' using errcode='42501'; end if;
    insert into public.study_manual_entries(id,user_id,subject_id,day,minutes)
      values((payload->>'id')::uuid,uid,(payload->>'subjectId')::uuid,(payload->>'day')::date,(payload->>'minutes')::integer)
      on conflict(id) do nothing;
  elsif action='remove_manual' then
    delete from public.study_manual_entries where user_id=uid and id=(payload->>'id')::uuid;
  elsif action='document' then
    insert into public.study_documents(id,user_id,title,object_key,byte_size,folder)
      values(doc,uid,payload->>'title',uid::text||'/'||doc::text||'.pdf',
        (payload->>'byteSize')::integer,coalesce(payload->>'folder',''));
  elsif action='reading' then
    insert into public.document_progress(user_id,document_id,page) values(uid,doc,(payload->>'page')::integer)
      on conflict(user_id,document_id) do update set page=excluded.page;
  elsif action='mark' then
    insert into public.document_marks(user_id,document_id,page,kind,text,rect)
      values(uid,doc,(payload->>'page')::integer,payload->>'kind',coalesce(payload->>'text',''),payload->'rect');
  elsif action='remove_mark' then
    delete from public.document_marks where user_id=uid and id=(payload->>'id')::uuid;
  elsif action='remove_document' then
    -- Never remove documents referenced by the study ledger.
    delete from public.document_marks where user_id=uid and document_id=doc;
    delete from public.document_progress where user_id=uid and document_id=doc;
    delete from public.study_documents where user_id=uid and id=doc;
  elsif action='share' then
    if not exists(select from public.creator_profiles where user_id=uid) then
      raise exception 'Creator required' using errcode='42501'; end if;
    perform pg_advisory_xact_lock(hashtextextended(uid::text,421));
    insert into public.preparation_share_settings(user_id,enabled,show_duration,show_progress,show_streaks)
      values(uid,coalesce((payload->>'enabled')::boolean,false),coalesce((payload->>'duration')::boolean,false),
        coalesce((payload->>'progress')::boolean,false),coalesce((payload->>'streaks')::boolean,false))
      on conflict(user_id) do update set enabled=excluded.enabled,show_duration=excluded.show_duration,
        show_progress=excluded.show_progress,show_streaks=excluded.show_streaks;
    delete from public.preparation_share_days where user_id=uid;
    delete from public.preparation_share_tasks where user_id=uid;
    delete from public.preparation_share_topics where user_id=uid;
    for d in select value::date from jsonb_array_elements_text(coalesce(payload->'days','[]')) loop
      insert into public.preparation_share_days values(uid,d) on conflict do nothing;
    end loop;
    for item in select value::uuid from jsonb_array_elements_text(coalesce(payload->'tasks','[]')) loop
      if not exists(select from public.preparation_tasks where id=item and user_id=uid) then
        raise exception 'Task unavailable' using errcode='42501'; end if;
      insert into public.preparation_share_tasks values(uid,item) on conflict do nothing;
    end loop;
    for item in select value::uuid from jsonb_array_elements_text(coalesce(payload->'topics','[]')) loop
      if not exists(select from public.canonical_topics where id=item and (owner_id=uid or (owner_id is null and provenance='verified'))) then
        raise exception 'Topic unavailable' using errcode='42501'; end if;
      insert into public.preparation_share_topics values(uid,item) on conflict do nothing;
    end loop;
  else raise exception 'Unknown study action' using errcode='22023'; end if;
end $$;

-- Explicit projection only. No notes, documents, account fields or unselected records.
create function public.crow_shared_preparation(handle text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare viewer uuid := crow_private.actor(); owner uuid; cfg public.preparation_share_settings%rowtype;
begin
  select c.user_id into owner from public.creator_profiles c join public.profiles p on p.id=c.user_id
    where c.display_handle=handle and c.preparation_mode='public' and p.account_status='active';
  select * into cfg from public.preparation_share_settings where user_id=owner and enabled;
  if not found then return null; end if;
  return jsonb_build_object(
    'days',coalesce((select jsonb_agg(day order by day) from public.preparation_share_days where user_id=owner),'[]'::jsonb),
    'tasks',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'date',t.task_date,
      'status',t.status,'subject',t.subject_slug) order by t.task_date)
      from public.preparation_share_tasks x join public.preparation_tasks t on t.id=x.task_id
      where x.user_id=owner and t.user_id=owner),'[]'::jsonb),
    'topics',coalesce((select jsonb_agg(jsonb_build_object('title',t.title,'state',p.state,
      'date',(p.updated_at at time zone 'Asia/Kolkata')::date))
      from public.preparation_share_topics x join public.canonical_topics t on t.id=x.topic_id
      join public.topic_progress p on p.topic_id=t.id and p.user_id=owner where x.user_id=owner
      and (t.owner_id=owner or (t.owner_id is null and t.provenance='verified'))),'[]'::jsonb),
    'durationEnabled',cfg.show_duration,'progressEnabled',cfg.show_progress,'streaksEnabled',cfg.show_streaks,
    'metrics',case when cfg.show_duration or cfg.show_progress or cfg.show_streaks
      then crow_private.shared_study_metrics(owner,cfg.show_duration,cfg.show_progress,cfg.show_streaks) else null end
  );
end $$;

revoke all on function crow_private.shared_study_metrics(uuid,boolean,boolean,boolean) from public,anon,authenticated;
revoke all on function public.crow_study_transition(text,jsonb),public.crow_study_snapshot(),
  public.crow_study_change(text,jsonb),public.crow_shared_preparation(text),public.crow_study_metrics(),
  public.crow_storage_owner(text) from public,anon,authenticated;
grant execute on function public.crow_study_transition(text,jsonb),public.crow_study_snapshot(),
  public.crow_study_change(text,jsonb),public.crow_shared_preparation(text),public.crow_study_metrics()
  to authenticated;
grant execute on function public.crow_storage_owner(text) to anon,authenticated;

-- Appended only inside the generated rollback rehearsal. Never run independently.
create temporary table bg_checks(label text primary key) on commit drop;
create temporary table bg_fixture(topic uuid,task uuid,session uuid,document uuid) on commit drop;
grant select,insert on bg_checks to authenticated,anon;
grant select,insert,update on bg_fixture to authenticated;
create function pg_temp.bg_check(ok boolean,label text) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FAILED: %',label; end if;
  insert into pg_temp.bg_checks values(label);
end $$;
create function pg_temp.bg_denied(statement text) returns void language plpgsql as $$
begin
  begin execute statement; raise exception 'Expected denied: %',statement;
  exception when insufficient_privilege then null; end;
  insert into pg_temp.bg_checks values(statement);
end $$;
grant execute on function pg_temp.bg_check(boolean,text),pg_temp.bg_denied(text) to authenticated,anon;
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('7c440000-0000-4000-8000-000000000001','crow-bg-a@example.invalid',now(),'{}'),
 ('7c440000-0000-4000-8000-000000000002','crow-bg-b@example.invalid',now(),'{}');
set local role anon;
select pg_temp.bg_denied('select public.crow_study_snapshot()');
select pg_temp.bg_denied('select public.crow_study_transition(''start'',''{}'')');
reset role;
select set_config('request.jwt.claim.sub','7c440000-0000-4000-8000-000000000001',true);
set local role authenticated;
insert into bg_fixture select (public.crow_preparation_change('topic_create',
  jsonb_build_object('subjectId',subject_id,'title','CROW temporary BG topic'))->>'id')::uuid,null,null,
  '7c440000-0000-4000-8000-000000000003'::uuid from public.exam_subjects order by exam_id,subject_id limit 1;
update bg_fixture f set task=(select (public.crow_preparation_change('task_create',jsonb_build_object(
  'examId',x.exam_id,'subjectId',x.subject_id,'topicId',f.topic,'title','CROW temporary BG task',
  'notes','Private BG note','plannedMinutes',20,'date',(now() at time zone 'Asia/Kolkata')::date,
  'requestKey','7c440000-0000-4000-8000-000000000004'))->>'id')::uuid
  from public.exam_subjects x join public.canonical_topics t on t.subject_id=x.subject_id
  where t.id=f.topic order by x.exam_id limit 1);
select public.crow_study_change('document',jsonb_build_object('documentId',document,
  'title','CROW temporary BG PDF','byteSize',100)) from bg_fixture;
update bg_fixture f set session=(select (public.crow_study_transition('start',jsonb_build_object(
  'subjectId',t.subject_id,'topicId',f.topic,'taskId',f.task,'documentId',f.document))->>'id')::uuid
  from public.canonical_topics t where t.id=f.topic);
select pg_temp.bg_check((select count(*)=1 from public.study_sessions where id=session),
  'running session visible to owner') from bg_fixture;
select pg_temp.bg_denied('insert into public.study_sessions(user_id,subject_id,state) values(auth.uid(),gen_random_uuid(),''running'')');
select public.crow_study_transition('pause',jsonb_build_object('sessionId',session,'version',1)) from bg_fixture;
select public.crow_study_transition('resume',jsonb_build_object('sessionId',session,'version',2)) from bg_fixture;
select public.crow_study_transition('save',jsonb_build_object('sessionId',session,'version',3)) from bg_fixture;
select pg_temp.bg_check((select count(*)=2 and count(ended_at)=2 from public.study_intervals
  where session_id=session),'pause and resume intervals') from bg_fixture;
select public.crow_study_change('diary',jsonb_build_object('day',(now() at time zone 'Asia/Kolkata')::date,'note','Private BG diary'));
select public.crow_study_change('manual',jsonb_build_object('id','7c440000-0000-4000-8000-000000000005',
  'subjectId',t.subject_id,'day',(now() at time zone 'Asia/Kolkata')::date,'minutes',10))
  from bg_fixture f join public.canonical_topics t on t.id=f.topic;
select pg_temp.bg_check((public.crow_study_metrics()->'duration'->>'seconds')::numeric>=600,'manual duration in metrics');
select public.crow_activate_creator('{"displayHandle":"crow-bg-7c44-a","bio":"Temporary fixture",
  "preparationMode":"public","expertiseSubjects":[],"teachingLanguages":[],"preparationInterests":[]}');
reset role;
insert into public.preparation_tasks(id,user_id,exam_slug,subject_slug,title,task_date,is_public)
  select '7c440000-0000-4000-8000-000000000006',user_id,exam_slug,subject_slug,
    'CROW temporary legacy task',task_date,true from public.preparation_tasks where id=(select task from bg_fixture);
set local role authenticated;
select pg_temp.bg_check((select count(*)=0 from public.crow_shared_tasks('crow-bg-7c44-a')),
  'legacy public flag without consent is not exposed');
select public.crow_study_change('share',jsonb_build_object('enabled',true,'duration',true,'progress',true,
  'streaks',true,'tasks',jsonb_build_array(task),'topics',jsonb_build_array(topic),
  'days',jsonb_build_array((now() at time zone 'Asia/Kolkata')::date))) from bg_fixture;
select pg_temp.bg_check((select count(*)=1 from public.crow_shared_tasks('crow-bg-7c44-a')),
  'legacy endpoint requires selected task consent');
select pg_temp.bg_check(public.crow_storage_owner('7c440000-0000-4000-8000-000000000001/7c440000-0000-4000-8000-000000000003.pdf'),
  'owner storage path allowed');
reset role;
select set_config('request.jwt.claim.sub','7c440000-0000-4000-8000-000000000002',true);
set local role authenticated;
select pg_temp.bg_check(not exists(select from public.study_sessions),'cross-account sessions hidden');
select pg_temp.bg_check(not exists(select from public.preparation_diary),'cross-account diary hidden');
select pg_temp.bg_check(not exists(select from public.study_documents),'cross-account documents hidden');
select pg_temp.bg_check(not public.crow_storage_owner('7c440000-0000-4000-8000-000000000001/7c440000-0000-4000-8000-000000000003.pdf'),
  'cross-account storage path denied');
select pg_temp.bg_check(public.crow_shared_preparation('crow-bg-7c44-a') is not null,'opt-in projection visible');
select pg_temp.bg_check(position('Private BG' in public.crow_shared_preparation('crow-bg-7c44-a')::text)=0,
  'private notes excluded');
select pg_temp.bg_check(not (public.crow_shared_preparation('crow-bg-7c44-a') ? 'documents'),'documents excluded');
reset role;
select set_config('request.jwt.claim.sub','7c440000-0000-4000-8000-000000000001',true);
set local role authenticated;
update public.creator_profiles set preparation_mode='private' where user_id=auth.uid();
reset role;
select set_config('request.jwt.claim.sub','7c440000-0000-4000-8000-000000000002',true);
set local role authenticated;
select pg_temp.bg_check(public.crow_shared_preparation('crow-bg-7c44-a') is null,'private mode revokes projection');
select pg_temp.bg_check((select count(*)=0 from public.crow_shared_tasks('crow-bg-7c44-a')),
  'private mode revokes legacy projection');
reset role;
select jsonb_build_object('passed',count(*),'checks',jsonb_agg(label order by label)) as results from bg_checks;

rollback;
