-- Generated locally from 003. SHA256: 08ea47ee57b512a88dc20e0c60f2a3c9b49cced907fad96217853ec254e24107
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

do $$
declare h text; versions text[];
begin
  execute 'select array_agg(version order by version) from supabase_migrations.schema_migrations' into versions;
  if versions is distinct from array['001','002']::text[] then
    raise exception 'Stop: unexpected migration history'; end if;
  select md5(string_agg(e.evtname||'|'||coalesce(concat_ws('|',e.evtevent,e.evtenabled,
    e.evttags::text,pg_get_userbyid(e.evtowner),pg_get_functiondef(e.evtfoid)),''),
    E'\n' order by e.evtname)) into h from pg_event_trigger e;
  if h is distinct from '2feb84c8164aa60a21b5a170005f02ac' then
    raise exception 'Stop: event trigger definitions changed'; end if;
  if exists(select from auth.users where id in
    ('7c420000-0000-4000-8000-000000000001','7c420000-0000-4000-8000-000000000002')
    or email in ('crow-2a-1@example.invalid','crow-2a-2@example.invalid'))
    or exists(select from public.creator_profiles where display_handle='crow-2a-7c42-a')
    or exists(select from public.institutes where slug in ('crow-2a-7c42-a','crow-2a-7c42-b')) then
    raise exception 'Stop: fixture identity collision'; end if;
end $$;
-- Phase 2A. Additive only. Review and test on an isolated database before any hosted application.

create table public.canonical_topics (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id),
  parent_id uuid references public.canonical_topics(id),
  owner_id uuid references public.profiles(id),
  canonical_key text not null,
  title text not null check (length(btrim(title)) between 1 and 200),
  provenance text not null check (provenance in ('verified','user_defined','development')),
  source_reference text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((provenance='user_defined' and owner_id is not null)
    or (provenance in ('verified','development') and owner_id is null)),
  check (provenance <> 'verified' or (source_reference is not null and reviewed_at is not null))
);
create unique index canonical_global_key on public.canonical_topics(subject_id,canonical_key) where owner_id is null;
create unique index canonical_owner_key on public.canonical_topics(owner_id,subject_id,canonical_key) where owner_id is not null;
create index canonical_parent on public.canonical_topics(parent_id);

create table public.syllabuses (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null,
  subject_id uuid not null,
  version text not null,
  source_reference text not null,
  review_status text not null check (review_status in ('draft','verified','development')),
  is_active boolean not null default false,
  foreign key (exam_id,subject_id) references public.exam_subjects(exam_id,subject_id),
  unique (exam_id,subject_id,version)
);
create unique index syllabus_active_pair on public.syllabuses(exam_id,subject_id) where is_active;
create table public.syllabus_items (
  id uuid primary key default gen_random_uuid(),
  syllabus_id uuid not null references public.syllabuses(id),
  topic_id uuid not null references public.canonical_topics(id),
  parent_id uuid,
  required_depth text not null default '',
  sort_order integer not null default 0,
  unique (syllabus_id,topic_id),
  unique (syllabus_id,id),
  foreign key (syllabus_id,parent_id) references public.syllabus_items(syllabus_id,id),
  check (parent_id is distinct from id)
);
create index syllabus_tree on public.syllabus_items(syllabus_id,parent_id,sort_order);
create index syllabus_topic on public.syllabus_items(topic_id);

-- Curated mappings must never reference private or cross-subject topics.
create function crow_private.validate_syllabus_item() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from public.syllabuses s join public.canonical_topics t on t.id=new.topic_id
    where s.id=new.syllabus_id and t.subject_id=s.subject_id and t.owner_id is null
      and (s.review_status <> 'verified' or t.provenance='verified')) then
    raise exception 'Syllabus topic must be a compatible global topic' using errcode='23514';
  end if;
  if new.parent_id is not null and exists(
    with recursive ancestors as (
      select id,parent_id from public.syllabus_items where id=new.parent_id
      union
      select i.id,i.parent_id from public.syllabus_items i join ancestors a on i.id=a.parent_id
    ) select from ancestors where id=new.id
  ) then raise exception 'Syllabus cycle' using errcode='23514'; end if;
  return new;
end $$;
create trigger validate_syllabus_item before insert or update on public.syllabus_items
  for each row execute function crow_private.validate_syllabus_item();
create function crow_private.validate_syllabus_scope() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if exists(select from public.syllabus_items i join public.canonical_topics t on t.id=i.topic_id
    where i.syllabus_id=old.id and (t.subject_id<>new.subject_id or t.owner_id is not null
      or (new.review_status='verified' and t.provenance<>'verified'))) then
    raise exception 'Syllabus scope conflicts with its topics' using errcode='23514';
  end if;
  return new;
end $$;
create trigger validate_syllabus_scope before update of subject_id,review_status on public.syllabuses
  for each row execute function crow_private.validate_syllabus_scope();
create function crow_private.guard_mapped_topic() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if (new.subject_id,new.owner_id,new.provenance) is distinct from (old.subject_id,old.owner_id,old.provenance)
    and exists(select from public.syllabus_items where topic_id=old.id) then
    raise exception 'Mapped topic identity is immutable' using errcode='23514';
  end if;
  return new;
end $$;
create trigger guard_mapped_topic before update of subject_id,owner_id,provenance on public.canonical_topics
  for each row execute function crow_private.guard_mapped_topic();
revoke all on function crow_private.validate_syllabus_item(),crow_private.validate_syllabus_scope(),
  crow_private.guard_mapped_topic() from public,anon,authenticated;

create table public.topic_progress (
  user_id uuid not null references public.profiles(id),
  topic_id uuid not null references public.canonical_topics(id),
  state text not null check (state in ('not_started','in_progress','studied','practiced','revised')),
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id,topic_id)
);
create table public.syllabus_item_progress (
  user_id uuid not null references public.profiles(id),
  syllabus_item_id uuid not null references public.syllabus_items(id),
  state text not null check (state in ('not_started','in_progress','studied','practiced','revised')),
  version integer not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id,syllabus_item_id)
);
create table public.personal_roadmaps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  title text not null check (length(btrim(title)) between 1 and 200),
  exam_id uuid references public.exams(id),
  start_date date not null,
  deadline date,
  request_key uuid,
  status text not null default 'active' check (status in ('active','completed','archived')),
  created_at timestamptz not null default now(),
  check (deadline is null or deadline >= start_date)
);
create index roadmap_owner on public.personal_roadmaps(user_id,created_at);
create unique index roadmap_request on public.personal_roadmaps(user_id,request_key) where request_key is not null;
create table public.roadmap_items (
  id uuid primary key default gen_random_uuid(),
  roadmap_id uuid not null references public.personal_roadmaps(id),
  topic_id uuid references public.canonical_topics(id),
  syllabus_item_id uuid references public.syllabus_items(id),
  target_id uuid references public.preparation_targets(id),
  request_key uuid,
  sort_order integer not null default 0,
  check (topic_id is not null or syllabus_item_id is not null or target_id is not null)
);
create index roadmap_item_order on public.roadmap_items(roadmap_id,sort_order);
create unique index roadmap_item_request on public.roadmap_items(roadmap_id,request_key) where request_key is not null;

create table public.timetable_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  title text not null check (length(btrim(title)) between 1 and 200),
  exam_id uuid not null,
  subject_id uuid not null,
  topic_id uuid references public.canonical_topics(id),
  syllabus_item_id uuid references public.syllabus_items(id),
  roadmap_item_id uuid references public.roadmap_items(id),
  target_id uuid references public.preparation_targets(id),
  request_key uuid,
  created_at timestamptz not null default now(),
  foreign key (exam_id,subject_id) references public.exam_subjects(exam_id,subject_id)
);
create index timetable_owner on public.timetable_rules(user_id);
create unique index timetable_request on public.timetable_rules(user_id,request_key) where request_key is not null;
create table public.timetable_rule_revisions (
  id uuid primary key default gen_random_uuid(),
  rule_id uuid not null references public.timetable_rules(id),
  effective_date date not null,
  recurrence jsonb not null,
  local_time time,
  planned_minutes integer not null check (planned_minutes between 1 and 1440),
  timezone text not null default 'Asia/Kolkata' check (timezone='Asia/Kolkata'),
  created_at timestamptz not null default now(),
  unique (rule_id,effective_date)
);
alter table public.preparation_targets
  add column roadmap_id uuid references public.personal_roadmaps(id),
  add column request_key uuid;
create unique index target_request_unique on public.preparation_targets(user_id,request_key) where request_key is not null;
alter table public.preparation_tasks
  add column topic_id uuid references public.canonical_topics(id),
  add column syllabus_item_id uuid references public.syllabus_items(id),
  add column roadmap_item_id uuid references public.roadmap_items(id),
  add column target_id uuid references public.preparation_targets(id),
  add column timetable_rule_id uuid references public.timetable_rules(id),
  add column rule_revision_id uuid references public.timetable_rule_revisions(id),
  add column nominal_date date,
  add column planned_time time,
  add column schedule_state text not null default 'active' check (schedule_state in ('active','cancelled')),
  add column schedule_version integer not null default 1 check (schedule_version > 0),
  add column request_key uuid,
  add constraint task_occurrence_identity check (
    (timetable_rule_id is null and rule_revision_id is null and nominal_date is null)
    or (timetable_rule_id is not null and rule_revision_id is not null and nominal_date is not null)
  );
create unique index task_occurrence_unique on public.preparation_tasks(timetable_rule_id,nominal_date)
  where timetable_rule_id is not null;
create unique index task_request_unique on public.preparation_tasks(user_id,request_key) where request_key is not null;
create index task_owner_subject_date on public.preparation_tasks(user_id,subject_slug,task_date);
create index target_owner_date on public.preparation_targets(user_id,target_date);
create table public.task_schedule_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.preparation_tasks(id),
  user_id uuid not null references public.profiles(id),
  kind text not null check (kind in ('materialized','moved','cancelled')),
  old_date date,
  new_date date,
  request_key uuid,
  created_at timestamptz not null default now()
);
create unique index schedule_event_request on public.task_schedule_events(user_id,request_key)
  where request_key is not null;
create index schedule_event_task on public.task_schedule_events(task_id,created_at);

create function crow_private.guard_cancelled_task() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.schedule_state='cancelled' then
    raise exception 'Cancelled occurrence cannot be edited' using errcode='22023';
  end if;
  if new.is_public and (new.request_key is not null or new.timetable_rule_id is not null) then
    raise exception 'Phase 2 preparation cannot be shared yet' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function crow_private.guard_cancelled_task() from public,anon,authenticated;
create trigger guard_cancelled_task before update on public.preparation_tasks
  for each row execute function crow_private.guard_cancelled_task();

-- New tables are readable only through scoped RLS. Mutations use reviewed RPCs.
do $$
declare t text;
begin
  foreach t in array array['canonical_topics','syllabuses','syllabus_items','topic_progress',
    'syllabus_item_progress','personal_roadmaps','roadmap_items','timetable_rules',
    'timetable_rule_revisions','task_schedule_events'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
  end loop;
end $$;
create policy topic_read on public.canonical_topics for select to authenticated using (
  (select crow_private.actor()) is not null and
  ((owner_id is null and provenance='verified') or owner_id=(select crow_private.actor()))
);
create policy syllabus_read on public.syllabuses for select to authenticated using (
  (select crow_private.actor()) is not null and review_status='verified'
);
create policy item_read on public.syllabus_items for select to authenticated using (
  exists(select from public.syllabuses s where s.id=syllabus_id)
);
create policy topic_progress_read on public.topic_progress for select to authenticated
  using (user_id=(select crow_private.actor()));
create policy item_progress_read on public.syllabus_item_progress for select to authenticated
  using (user_id=(select crow_private.actor()));
create policy roadmap_read on public.personal_roadmaps for select to authenticated
  using (user_id=(select crow_private.actor()));
create policy roadmap_item_read on public.roadmap_items for select to authenticated using (
  exists(select from public.personal_roadmaps r where r.id=roadmap_id and r.user_id=(select crow_private.actor()))
);
create policy rule_read on public.timetable_rules for select to authenticated
  using (user_id=(select crow_private.actor()));
create policy revision_read on public.timetable_rule_revisions for select to authenticated using (
  exists(select from public.timetable_rules r where r.id=rule_id and r.user_id=(select crow_private.actor()))
);
create policy event_read on public.task_schedule_events for select to authenticated
  using (user_id=(select crow_private.actor()));

-- Existing column grants in 002 do not include the new references.
create function crow_private.prep_refs(uid uuid, eid uuid, sid uuid, tid uuid, iid uuid, rid uuid, gid uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists(select from public.exam_subjects where exam_id=eid and subject_id=sid) then
    raise exception 'Invalid exam and subject' using errcode='22023';
  end if;
  if tid is not null and not exists(select from public.canonical_topics t where t.id=tid
    and t.subject_id=sid and ((t.owner_id is null and t.provenance='verified') or t.owner_id=uid)) then
    raise exception 'Topic unavailable' using errcode='42501';
  end if;
  if iid is not null and not exists(select from public.syllabus_items i
    join public.syllabuses s on s.id=i.syllabus_id where i.id=iid and s.exam_id=eid
    and s.subject_id=sid and s.review_status='verified' and (tid is null or i.topic_id=tid)) then
    raise exception 'Syllabus item mismatch' using errcode='22023';
  end if;
  if rid is not null and not exists(select from public.roadmap_items i
    join public.personal_roadmaps r on r.id=i.roadmap_id
    left join public.syllabus_items si on si.id=i.syllabus_item_id
    left join public.syllabuses sy on sy.id=si.syllabus_id
    left join public.canonical_topics t on t.id=i.topic_id
    left join public.preparation_targets g on g.id=i.target_id
    join public.exams e on e.id=eid
    where i.id=rid and r.user_id=uid and (r.exam_id is null or r.exam_id=eid)
      and (i.topic_id is null or t.subject_id=sid)
      and (i.syllabus_item_id is null or (sy.exam_id=eid and sy.subject_id=sid))
      and (i.target_id is null or (g.user_id=uid and g.exam_slug=e.slug and
        (g.subject_slug is null or g.subject_slug=(select slug from public.subjects where id=sid))))) then
    raise exception 'Roadmap item unavailable' using errcode='42501';
  end if;
  if gid is not null and not exists(select from public.preparation_targets g
    join public.exams e on e.slug=g.exam_slug join public.subjects s on s.slug=g.subject_slug
    where g.id=gid and g.user_id=uid and e.id=eid and s.id=sid) then
    -- An exam-wide target may have no subject.
    if not exists(select from public.preparation_targets g join public.exams e on e.slug=g.exam_slug
      where g.id=gid and g.user_id=uid and e.id=eid and g.subject_slug is null) then
      raise exception 'Target unavailable or incompatible' using errcode='42501';
    end if;
  end if;
end $$;

create function crow_private.validate_recurrence(r jsonb) returns void
language plpgsql immutable set search_path='' as $$
declare k text := r->>'kind'; a date; b date; n integer; x text;
begin
  if k is null or k not in ('once','daily','weekly','custom') then
    raise exception 'Invalid recurrence kind' using errcode='22023';
  end if;
  a := (r->>'startDate')::date; b := (r->>'endDate')::date;
  n := coalesce((r->>'interval')::integer,1);
  if a is null or (b is not null and b<a) or n<1 or n>365 then
    raise exception 'Invalid recurrence bounds' using errcode='22023';
  end if;
  if k='weekly' or (k='custom' and not (r ? 'dates')) then
    if jsonb_typeof(r->'weekdays') is distinct from 'array' or jsonb_array_length(r->'weekdays')=0 then
      raise exception 'Weekdays required' using errcode='22023';
    end if;
    for x in select jsonb_array_elements_text(r->'weekdays') loop
      if x !~ '^[1-7]$' then raise exception 'Invalid weekday' using errcode='22023'; end if;
    end loop;
  end if;
  if k='custom' and r ? 'dates' then
    if jsonb_typeof(r->'dates') is distinct from 'array' or jsonb_array_length(r->'dates') not between 1 and 366 then
      raise exception 'Invalid custom dates' using errcode='22023';
    end if;
    for x in select jsonb_array_elements_text(r->'dates') loop
      if x !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or x::date<a or (b is not null and x::date>b) then
        raise exception 'Invalid custom date' using errcode='22023';
      end if;
    end loop;
  end if;
end $$;

create function crow_private.recurrence_matches(r jsonb,d date) returns boolean
language plpgsql immutable set search_path='' as $$
declare a date := (r->>'startDate')::date; b date := (r->>'endDate')::date;
  n integer := coalesce((r->>'interval')::integer,1); k text := r->>'kind'; dow text;
begin
  if d<a or (b is not null and d>b) then return false; end if;
  if k='once' then return d=a; end if;
  if k='daily' then return (d-a)%n=0; end if;
  if k='custom' and r ? 'dates' then
    return exists(select from jsonb_array_elements_text(r->'dates') x where x::date=d);
  end if;
  dow := extract(isodow from d)::integer::text;
  return ((d-(a-(extract(isodow from a)::integer-1)))/7)%n=0
    and exists(select from jsonb_array_elements_text(r->'weekdays') x where x=dow);
end $$;

create function public.crow_preparation_change(action text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  uid uuid := crow_private.actor(); eid uuid; sid uuid; tid uuid; iid uuid; rid uuid; gid uuid;
  id_out uuid; rev uuid; rule uuid; req uuid := (payload->>'requestKey')::uuid;
  d date; first_day date; last_day date; rr record; old_task public.preparation_tasks%rowtype;
  state_in text; n integer; r jsonb; title_in text; changed integer := 0;
begin
  if action='topic_create' then
    sid := (payload->>'subjectId')::uuid; tid := (payload->>'parentId')::uuid;
    title_in := btrim(payload->>'title');
    if title_in is null or length(title_in) not between 1 and 200 or not exists(select from public.subjects where id=sid and is_active) then
      raise exception 'Invalid topic' using errcode='22023';
    end if;
    if tid is not null and not exists(select from public.canonical_topics where id=tid and subject_id=sid
      and ((owner_id is null and provenance='verified') or owner_id=uid)) then
      raise exception 'Parent unavailable' using errcode='42501';
    end if;
    insert into public.canonical_topics(subject_id,parent_id,owner_id,canonical_key,title,provenance)
      values(sid,tid,uid,lower(title_in),title_in,'user_defined')
      on conflict (owner_id,subject_id,canonical_key) where owner_id is not null do nothing returning id into id_out;
    if id_out is null then select id into id_out from public.canonical_topics where owner_id=uid and subject_id=sid and canonical_key=lower(title_in); end if;
  elsif action in ('topic_progress','item_progress') then
    state_in := payload->>'state';
    if state_in is null or state_in not in ('not_started','in_progress','studied','practiced','revised') then
      raise exception 'Invalid progress state' using errcode='22023';
    end if;
    if action='topic_progress' then
      tid := (payload->>'topicId')::uuid;
      if not exists(select from public.canonical_topics where id=tid and ((owner_id is null and provenance='verified') or owner_id=uid)) then
        raise exception 'Topic unavailable' using errcode='42501'; end if;
      insert into public.topic_progress(user_id,topic_id,state) values(uid,tid,state_in)
        on conflict (user_id,topic_id) do update set state=excluded.state,version=topic_progress.version+1,updated_at=now();
      id_out := tid;
    else
      iid := (payload->>'syllabusItemId')::uuid;
      if not exists(select from public.syllabus_items i join public.syllabuses s on s.id=i.syllabus_id
        where i.id=iid and s.review_status='verified') then raise exception 'Syllabus unavailable' using errcode='42501'; end if;
      insert into public.syllabus_item_progress(user_id,syllabus_item_id,state) values(uid,iid,state_in)
        on conflict (user_id,syllabus_item_id) do update set state=excluded.state,version=syllabus_item_progress.version+1,updated_at=now();
      id_out := iid;
    end if;
  elsif action='target_create' then
    eid := (payload->>'examId')::uuid; sid := (payload->>'subjectId')::uuid;
    if req is null or not exists(select from public.exams where id=eid)
      or (sid is not null and not exists(select from public.exam_subjects where exam_id=eid and subject_id=sid)) then
      raise exception 'Invalid target scope' using errcode='22023'; end if;
    title_in := btrim(payload->>'title');
    if title_in is null or length(title_in) not between 1 and 200
      or (payload->>'targetType') not in ('syllabus','revision','pyq','exam_date','milestone')
      or payload->>'targetType' is null or payload->>'date' is null then
      raise exception 'Invalid target' using errcode='22023'; end if;
    insert into public.preparation_targets(user_id,title,exam_slug,subject_slug,target_date,target_type,request_key)
      select uid,title_in,e.slug,s.slug,(payload->>'date')::date,payload->>'targetType',req
      from public.exams e left join public.subjects s on s.id=sid where e.id=eid
      on conflict (user_id,request_key) where request_key is not null do nothing returning id into id_out;
    if id_out is null then select id into id_out from public.preparation_targets where user_id=uid and request_key=req; end if;
  elsif action='roadmap_create' then
    eid := (payload->>'examId')::uuid;
    if req is null then raise exception 'Request key required' using errcode='22023'; end if;
    insert into public.personal_roadmaps(user_id,title,exam_id,start_date,deadline,request_key)
      values(uid,btrim(payload->>'title'),eid,(payload->>'startDate')::date,(payload->>'deadline')::date,req)
      on conflict (user_id,request_key) where request_key is not null do nothing returning id into id_out;
    if id_out is null then select id into id_out from public.personal_roadmaps where user_id=uid and request_key=req; end if;
  elsif action='roadmap_item' then
    rid := (payload->>'roadmapId')::uuid; tid := (payload->>'topicId')::uuid;
    iid := (payload->>'syllabusItemId')::uuid; gid := (payload->>'targetId')::uuid;
    if not exists(select from public.personal_roadmaps where id=rid and user_id=uid) then
      raise exception 'Roadmap unavailable' using errcode='42501'; end if;
    if tid is not null and not exists(select from public.canonical_topics where id=tid
      and ((owner_id is null and provenance='verified') or owner_id=uid)) then raise exception 'Topic unavailable' using errcode='42501'; end if;
    if iid is not null and not exists(select from public.syllabus_items i join public.syllabuses s on s.id=i.syllabus_id
      where i.id=iid and s.review_status='verified' and (tid is null or i.topic_id=tid)) then
      raise exception 'Syllabus item unavailable' using errcode='42501'; end if;
    if gid is not null and not exists(select from public.preparation_targets where id=gid and user_id=uid
      and (roadmap_id is null or roadmap_id=rid)) then raise exception 'Target unavailable' using errcode='42501'; end if;
    if exists(select from public.personal_roadmaps r where r.id=rid and r.exam_id is not null and (
      (iid is not null and not exists(select from public.syllabus_items i join public.syllabuses s on s.id=i.syllabus_id
        where i.id=iid and s.exam_id=r.exam_id)) or
      (gid is not null and not exists(select from public.preparation_targets g join public.exams e on e.slug=g.exam_slug
        where g.id=gid and e.id=r.exam_id)))) then raise exception 'Roadmap exam mismatch' using errcode='22023'; end if;
    if tid is not null and iid is not null and not exists(select from public.syllabus_items where id=iid and topic_id=tid) then
      raise exception 'Roadmap topic mismatch' using errcode='22023'; end if;
    if gid is not null then update public.preparation_targets set roadmap_id=rid where id=gid and user_id=uid; end if;
    if req is null then raise exception 'Request key required' using errcode='22023'; end if;
    insert into public.roadmap_items(roadmap_id,topic_id,syllabus_item_id,target_id,sort_order,request_key)
      values(rid,tid,iid,gid,coalesce((payload->>'sortOrder')::integer,0),req)
      on conflict (roadmap_id,request_key) where request_key is not null do nothing returning id into id_out;
    if id_out is null then select id into id_out from public.roadmap_items where roadmap_id=rid and request_key=req; end if;
  elsif action in ('task_create','rule_create') then
    eid := (payload->>'examId')::uuid; sid := (payload->>'subjectId')::uuid;
    tid := (payload->>'topicId')::uuid; iid := (payload->>'syllabusItemId')::uuid;
    rid := (payload->>'roadmapItemId')::uuid; gid := (payload->>'targetId')::uuid;
    perform crow_private.prep_refs(uid,eid,sid,tid,iid,rid,gid);
    title_in := btrim(payload->>'title'); n := (payload->>'plannedMinutes')::integer;
    if title_in is null or length(title_in) not between 1 and 200 or n is null or n not between 1 and 1440 then
      raise exception 'Invalid task' using errcode='22023'; end if;
    if action='task_create' then
      if req is null then raise exception 'Request key required' using errcode='22023'; end if;
      insert into public.preparation_tasks(user_id,exam_slug,subject_slug,title,notes,planned_minutes,task_date,
        topic_id,syllabus_item_id,roadmap_item_id,target_id,request_key)
        select uid,e.slug,s.slug,title_in,coalesce(payload->>'notes',''),n,(payload->>'date')::date,tid,iid,rid,gid,req
        from public.exams e,public.subjects s where e.id=eid and s.id=sid
        on conflict (user_id,request_key) where request_key is not null do nothing returning id into id_out;
      if id_out is null then select id into id_out from public.preparation_tasks where user_id=uid and request_key=req; end if;
    else
      r := payload->'recurrence'; perform crow_private.validate_recurrence(r);
      if req is null then raise exception 'Request key required' using errcode='22023'; end if;
      insert into public.timetable_rules(user_id,title,exam_id,subject_id,topic_id,syllabus_item_id,roadmap_item_id,target_id,request_key)
        values(uid,title_in,eid,sid,tid,iid,rid,gid,req)
        on conflict (user_id,request_key) where request_key is not null do nothing returning id into id_out;
      if id_out is null then
        select id into id_out from public.timetable_rules where user_id=uid and request_key=req;
      else
        insert into public.timetable_rule_revisions(rule_id,effective_date,recurrence,local_time,planned_minutes)
          values(id_out,(r->>'startDate')::date,r,(payload->>'localTime')::time,n);
      end if;
    end if;
  elsif action='rule_revise' then
    rule := (payload->>'ruleId')::uuid; r := payload->'recurrence';
    if not exists(select from public.timetable_rules where id=rule and user_id=uid) then
      raise exception 'Rule unavailable' using errcode='42501'; end if;
    perform crow_private.validate_recurrence(r);
    d := (payload->>'effectiveDate')::date; n := (payload->>'plannedMinutes')::integer;
    if d is null or d<(now() at time zone 'Asia/Kolkata')::date or (r->>'startDate')::date<d or n not between 1 and 1440 then
      raise exception 'Invalid revision' using errcode='22023'; end if;
    insert into public.timetable_rule_revisions(rule_id,effective_date,recurrence,local_time,planned_minutes)
      values(rule,d,r,(payload->>'localTime')::time,n) returning id into id_out;
  elsif action='schedule_generate' then
    rule := (payload->>'ruleId')::uuid; first_day := (payload->>'startDate')::date; last_day := (payload->>'endDate')::date;
    if first_day is null or last_day is null or last_day<first_day or last_day-first_day>92 then
      raise exception 'Invalid generation range' using errcode='22023'; end if;
    if not exists(select from public.timetable_rules where id=rule and user_id=uid) then raise exception 'Rule unavailable' using errcode='42501'; end if;
    for d in select generate_series(first_day,last_day,interval '1 day')::date loop
      select t.*,v.id as revision_id,v.recurrence,v.planned_minutes,v.local_time into rr
        from public.timetable_rules t join lateral (
          select * from public.timetable_rule_revisions where rule_id=t.id and effective_date<=d
          order by effective_date desc limit 1
        ) v on true where t.id=rule and t.user_id=uid;
      if found and crow_private.recurrence_matches(rr.recurrence,d) then
        insert into public.preparation_tasks(user_id,exam_slug,subject_slug,title,planned_minutes,task_date,
          topic_id,syllabus_item_id,roadmap_item_id,target_id,timetable_rule_id,rule_revision_id,nominal_date,planned_time)
          select uid,e.slug,s.slug,rr.title,rr.planned_minutes,d,rr.topic_id,rr.syllabus_item_id,
            rr.roadmap_item_id,rr.target_id,rule,rr.revision_id,d,rr.local_time
          from public.exams e,public.subjects s where e.id=rr.exam_id and s.id=rr.subject_id
          on conflict (timetable_rule_id,nominal_date) where timetable_rule_id is not null do nothing returning id into id_out;
        if id_out is not null then
          insert into public.task_schedule_events(task_id,user_id,kind,new_date) values(id_out,uid,'materialized',d);
          changed := changed+1;
        end if;
      end if;
    end loop;
    return jsonb_build_object('created',changed);
  elsif action in ('task_move','task_cancel') then
    if req is null then raise exception 'Request key required' using errcode='22023'; end if;
    select task_id into id_out from public.task_schedule_events where user_id=uid and request_key=req;
    if id_out is not null then return jsonb_build_object('id',id_out); end if;
    select * into old_task from public.preparation_tasks where id=(payload->>'taskId')::uuid and user_id=uid for update;
    if not found then raise exception 'Task unavailable' using errcode='42501'; end if;
    if old_task.status='completed' or old_task.schedule_state='cancelled' then
      raise exception 'Completed or cancelled work cannot be rescheduled' using errcode='22023'; end if;
    if old_task.schedule_version is distinct from (payload->>'version')::integer then
      raise exception 'Schedule changed; reload' using errcode='40001'; end if;
    id_out := old_task.id;
    if action='task_move' then
      d := (payload->>'date')::date;
      if d is null then raise exception 'Date required' using errcode='22023'; end if;
      update public.preparation_tasks set task_date=d,is_public=false,schedule_version=schedule_version+1 where id=id_out;
      insert into public.task_schedule_events(task_id,user_id,kind,old_date,new_date,request_key)
        values(id_out,uid,'moved',old_task.task_date,d,req);
    else
      update public.preparation_tasks set schedule_state='cancelled',is_public=false,schedule_version=schedule_version+1 where id=id_out;
      insert into public.task_schedule_events(task_id,user_id,kind,old_date,request_key)
        values(id_out,uid,'cancelled',old_task.task_date,req);
    end if;
  else
    raise exception 'Unknown preparation action' using errcode='22023';
  end if;
  return jsonb_build_object('id',id_out);
end $$;

create function public.crow_preparation_workspace(first_day date,last_day date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid := crow_private.actor();
begin
  if first_day is null or last_day is null or last_day<first_day or last_day-first_day>92 then
    raise exception 'Invalid date range' using errcode='22023'; end if;
  return jsonb_build_object(
    'topics',coalesce((select jsonb_agg(to_jsonb(t) order by t.title) from public.canonical_topics t
      where (t.owner_id is null and t.provenance='verified') or t.owner_id=uid),'[]'::jsonb),
    'syllabuses',coalesce((select jsonb_agg(to_jsonb(s)) from public.syllabuses s where review_status='verified'),'[]'::jsonb),
    'items',coalesce((select jsonb_agg(to_jsonb(i) order by i.sort_order) from public.syllabus_items i
      join public.syllabuses s on s.id=i.syllabus_id where s.review_status='verified'),'[]'::jsonb),
    'topicProgress',coalesce((select jsonb_agg(to_jsonb(p)) from public.topic_progress p where user_id=uid),'[]'::jsonb),
    'itemProgress',coalesce((select jsonb_agg(to_jsonb(p)) from public.syllabus_item_progress p where user_id=uid),'[]'::jsonb),
    'roadmaps',coalesce((select jsonb_agg(to_jsonb(r)) from public.personal_roadmaps r where user_id=uid),'[]'::jsonb),
    'roadmapItems',coalesce((select jsonb_agg(to_jsonb(i) order by i.sort_order) from public.roadmap_items i
      join public.personal_roadmaps r on r.id=i.roadmap_id where r.user_id=uid),'[]'::jsonb),
    'rules',coalesce((select jsonb_agg(to_jsonb(r)) from public.timetable_rules r where user_id=uid),'[]'::jsonb),
    'revisions',coalesce((select jsonb_agg(to_jsonb(v) order by v.effective_date) from public.timetable_rule_revisions v
      join public.timetable_rules r on r.id=v.rule_id where r.user_id=uid),'[]'::jsonb),
    'tasks',coalesce((select jsonb_agg(to_jsonb(t) order by task_date) from public.preparation_tasks t
      where user_id=uid and (task_date between first_day and last_day or nominal_date between first_day and last_day)),'[]'::jsonb),
    'targets',coalesce((select jsonb_agg(to_jsonb(g) order by target_date) from public.preparation_targets g where user_id=uid),'[]'::jsonb),
    'events',coalesce((select jsonb_agg(to_jsonb(e) order by created_at) from public.task_schedule_events e
      where user_id=uid and (e.old_date between first_day and last_day or e.new_date between first_day and last_day)),'[]'::jsonb),
    'exams',coalesce((select jsonb_agg(to_jsonb(e)) from public.exams e where is_active),'[]'::jsonb),
    'subjects',coalesce((select jsonb_agg(to_jsonb(s)) from public.subjects s where is_active),'[]'::jsonb),
    'examSubjects',coalesce((select jsonb_agg(to_jsonb(x)) from public.exam_subjects x),'[]'::jsonb)
  );
end $$;

revoke all on function crow_private.prep_refs(uuid,uuid,uuid,uuid,uuid,uuid,uuid),
  crow_private.validate_recurrence(jsonb),crow_private.recurrence_matches(jsonb,date) from public,anon,authenticated;
revoke all on function public.crow_preparation_change(text,jsonb),public.crow_preparation_workspace(date,date) from public,anon;
grant execute on function public.crow_preparation_change(text,jsonb),public.crow_preparation_workspace(date,date) to authenticated;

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
insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values
 ('7c420000-0000-4000-8000-000000000001','crow-2a-1@example.invalid',now(),'{}'),
 ('7c420000-0000-4000-8000-000000000002','crow-2a-2@example.invalid',now(),'{}');
-- Select a real taxonomy pair without inventing a verified syllabus.
create temporary table fixture as
  select exam_id,subject_id from public.exam_subjects order by exam_id,subject_id limit 1;
alter table fixture add column private_topic uuid, add column private_roadmap uuid, add column private_target uuid,
  add column academy_a uuid, add column academy_b uuid;
grant select,update on fixture to authenticated;
select pg_temp.check_true((select count(*)=1 from fixture),'taxonomy pair exists');
-- Synthetic catalog content exists only in this isolated rollback transaction.
insert into public.canonical_topics(id,subject_id,canonical_key,title,provenance,source_reference,reviewed_at)
  select '7c420000-0000-4000-8000-000000000020',subject_id,'isolated-fixture','Isolated fixture',
    'verified','isolated test fixture only',now() from fixture;
insert into public.syllabuses(id,exam_id,subject_id,version,source_reference,review_status,is_active)
  select '7c420000-0000-4000-8000-000000000021',exam_id,subject_id,'isolated-test',
    'isolated test fixture only','verified',true from fixture;
insert into public.syllabus_items(id,syllabus_id,topic_id,required_depth)
  values ('7c420000-0000-4000-8000-000000000022','7c420000-0000-4000-8000-000000000021',
    '7c420000-0000-4000-8000-000000000020','Isolated depth');
do $$
begin
  begin
    update public.canonical_topics set provenance='development' where id='7c420000-0000-4000-8000-000000000020';
    raise exception 'Expected mapped topic identity protection';
  exception when check_violation then null; end;
end $$;
select pg_temp.check_true(true,'mapped topic identity protected');
set local role anon;
select pg_temp.denied('select * from public.canonical_topics');
select pg_temp.denied($q$select public.crow_preparation_change('topic_create','{}')$q$);
reset role;
select set_config('request.jwt.claim.sub','7c420000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.crow_preparation_change('topic_create',jsonb_build_object(
  'title','Private fixture','subjectId',subject_id)) from fixture;
select pg_temp.check_true((select count(*)=1 from public.canonical_topics where owner_id=auth.uid()),'owner sees private topic');
update fixture set private_topic=(select id from public.canonical_topics where owner_id=auth.uid());
select pg_temp.denied('insert into public.topic_progress(user_id,topic_id,state) select auth.uid(),id,''studied'' from public.canonical_topics');
select pg_temp.denied($q$insert into public.syllabuses(exam_id,subject_id,version,source_reference,review_status)
  select exam_id,subject_id,'unauthorized','test','verified' from fixture$q$);
select public.crow_preparation_change('topic_progress',
  '{"topicId":"7c420000-0000-4000-8000-000000000020","state":"studied"}');
select pg_temp.check_true(not exists(select from public.syllabus_item_progress),'foundation does not imply exam depth');
select public.crow_preparation_change('item_progress',
  '{"syllabusItemId":"7c420000-0000-4000-8000-000000000022","state":"practiced"}');
select pg_temp.check_true((select state='studied' from public.topic_progress),'foundation unchanged by depth');
select public.crow_preparation_change('roadmap_create',jsonb_build_object(
  'title','Private roadmap','examId',exam_id,'startDate','2026-01-01',
  'requestKey','7c420000-0000-4000-8000-000000000030')) from fixture;
select public.crow_preparation_change('target_create',jsonb_build_object(
  'title','Private milestone','examId',exam_id,'subjectId',subject_id,'date','2026-01-30',
  'targetType','milestone','requestKey','7c420000-0000-4000-8000-000000000031')) from fixture;
select public.crow_preparation_change('roadmap_item',jsonb_build_object(
  'roadmapId',(select id from public.personal_roadmaps),'targetId',(select id from public.preparation_targets),
  'requestKey','7c420000-0000-4000-8000-000000000032'));
update fixture set private_roadmap=(select id from public.personal_roadmaps),
  private_target=(select id from public.preparation_targets);
select public.crow_preparation_change('rule_create',jsonb_build_object(
  'title','Daily fixture','examId',exam_id,'subjectId',subject_id,
  'requestKey','7c420000-0000-4000-8000-000000000010',
  'plannedMinutes',30,'localTime','09:30',
  'recurrence',jsonb_build_object('kind','daily','startDate','2026-01-01'))) from fixture;
select pg_temp.check_true((public.crow_preparation_change('schedule_generate',jsonb_build_object(
  'ruleId',(select id from public.timetable_rules),'startDate','2026-01-01','endDate','2026-01-02'))->>'created')::integer=2,'generate');
select pg_temp.check_true((public.crow_preparation_change('schedule_generate',jsonb_build_object(
  'ruleId',(select id from public.timetable_rules),'startDate','2026-01-01','endDate','2026-01-02'))->>'created')::integer=0,'idempotent generation');
select pg_temp.check_true((select count(*)=2 from public.preparation_tasks where planned_time='09:30'),'planned time retained');
select public.crow_preparation_change('task_move',jsonb_build_object(
  'taskId',(select id from public.preparation_tasks where nominal_date='2026-01-01'),
  'date','2026-01-03','version',1,'requestKey','7c420000-0000-4000-8000-000000000011'));
select pg_temp.check_true(exists(select from public.task_schedule_events
  where kind='moved' and old_date='2026-01-01' and new_date='2026-01-03'),'move history');
select pg_temp.denied($q$update public.preparation_tasks set is_public=true where nominal_date='2026-01-01'$q$);
update public.preparation_tasks set status='completed' where nominal_date='2026-01-02';
select public.crow_preparation_change('task_cancel',jsonb_build_object(
  'taskId',(select id from public.preparation_tasks where nominal_date='2026-01-01'),
  'version',2,'requestKey','7c420000-0000-4000-8000-000000000033'));
select pg_temp.check_true((select status='completed' from public.preparation_tasks where nominal_date='2026-01-02'),
  'completed occurrence survives cancellation');
select pg_temp.check_true((public.crow_preparation_change('schedule_generate',jsonb_build_object(
  'ruleId',(select id from public.timetable_rules),'startDate','2026-01-01','endDate','2026-01-02'))->>'created')::integer=0,
  'cancelled and completed identities retained');
select public.crow_activate_creator('{"displayHandle":"crow-2a-7c42-a","bio":"Isolated fixture",
  "preparationMode":"public","expertiseSubjects":[],"teachingLanguages":[],"preparationInterests":[]}');
select pg_temp.check_true(exists(select from public.user_roles where role_code='individual_creator'),'creator activation');
select pg_temp.check_true(not exists(select from public.crow_shared_tasks('crow-2a-7c42-a')),'new tasks not public');
update fixture set academy_a=(public.crow_create_institute(
  '{"name":"Isolated A","slug":"crow-2a-7c42-a","officialEmail":"a@example.invalid"}')->>'id')::uuid;
select pg_temp.check_true((public.crow_dashboard(academy_a)->>'can_manage_institute')::boolean,'administrator bootstrap') from fixture;
reset role;
select set_config('request.jwt.claim.sub','7c420000-0000-4000-8000-000000000002',true);
set local role authenticated;
select pg_temp.check_true(not exists(select from public.canonical_topics where owner_id is not null),'other owner cannot read private topics');
select pg_temp.check_true(not exists(select from public.timetable_rules),'other owner cannot read rules');
select pg_temp.check_true(not exists(select from public.preparation_tasks),'other owner cannot read tasks');
select pg_temp.check_true(not exists(select from public.personal_roadmaps),'other owner cannot read roadmaps');
select pg_temp.check_true(not exists(select from public.preparation_targets),'other owner cannot read targets');
select pg_temp.denied($q$select public.crow_preparation_change('topic_progress',
  jsonb_build_object('topicId',private_topic,'state','revised')) from fixture$q$);
select pg_temp.denied($q$select public.crow_preparation_change('roadmap_item',
  jsonb_build_object('roadmapId',private_roadmap,'targetId',private_target,
    'requestKey','7c420000-0000-4000-8000-000000000035')) from fixture$q$);
select pg_temp.denied($q$select public.crow_preparation_change('task_create',
  jsonb_build_object('examId',exam_id,'subjectId',subject_id,'targetId',private_target,
    'title','Unauthorized','plannedMinutes',30,'date','2026-01-01',
    'requestKey','7c420000-0000-4000-8000-000000000036')) from fixture$q$);
select pg_temp.denied($q$select public.crow_preparation_change('roadmap_item',
  '{"roadmapId":"7c420000-0000-4000-8000-000000000099","requestKey":"7c420000-0000-4000-8000-000000000034"}')$q$);
update fixture set academy_b=(public.crow_create_institute(
  '{"name":"Isolated B","slug":"crow-2a-7c42-b","officialEmail":"b@example.invalid"}')->>'id')::uuid;
select pg_temp.denied('select public.crow_dashboard(academy_a) from fixture');
select pg_temp.denied($q$select public.crow_invite(academy_a,'{"email":"x@example.invalid"}') from fixture$q$);
select pg_temp.check_true((public.crow_dashboard(academy_b)->>'can_manage_institute')::boolean,'second administrator scope') from fixture;
reset role;
update public.profiles set account_status='suspended' where id='7c420000-0000-4000-8000-000000000002';
set local role authenticated;
select pg_temp.denied($q$select public.crow_preparation_workspace('2026-01-01','2026-01-02')$q$);
reset role;

reset role;
select jsonb_build_object('assertions_passed',count(*),'assertions',
  jsonb_agg(jsonb_build_object('assertion',label,'expected',expected,'actual',actual) order by label))
  as security_results from pg_temp.crow_rehearsal_assertions;
rollback to savepoint security_fixtures;
release savepoint security_fixtures;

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

rollback;
