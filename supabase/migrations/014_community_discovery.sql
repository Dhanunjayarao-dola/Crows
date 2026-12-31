-- Phase 8. Rehearsal only until permanent execution is approved.
begin;
set local lock_timeout='5s';
create table crow_private.community_threads (
 id uuid primary key default gen_random_uuid(), author uuid not null references public.profiles(id),
 title text not null check(length(btrim(title)) between 8 and 160),
 body text not null check(length(btrim(body)) between 10 and 6000),
 exam text not null references public.exams(slug), subject text not null references public.subjects(slug),
 topic text not null check(length(btrim(topic)) between 1 and 160), language text not null references public.languages(code),
 kind text not null check(kind in ('doubt','strategy','pyq','question')),
 anonymous boolean not null default false, attachment text,
 status text not null default 'visible' check(status in ('visible','hidden')),
 accepted uuid, created_at timestamptz not null default now(), activity_at timestamptz not null default now(),
 search_vector tsvector generated always as (to_tsvector('simple',title||' '||body||' '||topic)) stored
);
create table crow_private.community_replies (
 id uuid primary key default gen_random_uuid(), thread uuid not null references crow_private.community_threads(id),
 author uuid not null references public.profiles(id), parent uuid references crow_private.community_replies(id),
 body text not null check(length(btrim(body)) between 1 and 6000), anonymous boolean not null default false,
 status text not null default 'visible' check(status in ('visible','hidden')), created_at timestamptz not null default now()
);
alter table crow_private.community_threads add foreign key(accepted) references crow_private.community_replies(id);
create table crow_private.community_votes (
 reply uuid references crow_private.community_replies(id), voter uuid references public.profiles(id),
 primary key(reply,voter)
);
create table crow_private.community_saves (
 thread uuid references crow_private.community_threads(id), user_id uuid references public.profiles(id), primary key(thread,user_id)
);
-- Provision scopes out of band only with owner approval. No client grant operation.
create table crow_private.community_staff (
 user_id uuid references public.profiles(id), scope text check(scope in ('moderation','recruitment','verification','restrictions')),
 primary key(user_id,scope)
);
create table crow_private.community_reports (
 id uuid primary key default gen_random_uuid(), reporter uuid not null references public.profiles(id),
 target_type text not null check(target_type in ('thread','reply','copyright','recruitment')),
 target uuid not null, reason text not null check(length(btrim(reason)) between 5 and 2000),
 status text not null default 'open' check(status in ('open','resolved')), created_at timestamptz not null default now(),
 unique(reporter,target_type,target)
);
create table crow_private.community_audit (
 id uuid primary key default gen_random_uuid(), actor uuid not null references public.profiles(id),
 action text not null, target uuid not null, reason text not null, created_at timestamptz not null default now()
);
create table crow_private.recruitment (
 id uuid primary key default gen_random_uuid(), author uuid not null references public.profiles(id),
 organization text not null check(length(btrim(organization)) between 2 and 180),
 title text not null check(length(btrim(title)) between 3 and 180),
 notice text not null check(length(btrim(notice)) between 1 and 100),
 category text not null check(category in ('railway','ssc','banking','upsc','state-psc','technical','other')),
 published date not null, opens date not null, closes date not null check(closes>=opens),
 details jsonb not null check(jsonb_typeof(details)='object' and octet_length(details::text)<=16000),
 official_url text check(official_url is null or official_url ~ '^https://[A-Za-z0-9][A-Za-z0-9.:-]*(/[^[:space:]]*)?$'),
 application_url text check(application_url is null or application_url ~ '^https://[A-Za-z0-9][A-Za-z0-9.:-]*(/[^[:space:]]*)?$'),
 status text not null default 'submitted' check(status in ('submitted','verified','rejected','removed')),
 verified_at timestamptz, verified_by uuid references public.profiles(id), created_at timestamptz not null default now(),
 search_vector tsvector generated always as (to_tsvector('simple',title||' '||organization||' '||notice||' '||category)) stored
);
create table crow_private.recruitment_saves (
 listing uuid references crow_private.recruitment(id), user_id uuid references public.profiles(id),
 state text not null check(state in ('interested','applied','scheduled','completed')), primary key(listing,user_id)
);
create table crow_private.notification_preferences (
 user_id uuid primary key references public.profiles(id), disabled text[] not null default '{}'
);
create table crow_private.community_notice_keys (
 user_id uuid references public.profiles(id), kind text, reference text, primary key(user_id,kind,reference)
);
create table crow_private.search_recent (
 user_id uuid references public.profiles(id), term text check(length(term) between 2 and 120),
 used_at timestamptz not null default now(), primary key(user_id,term)
);
create index community_search on crow_private.community_threads using gin(search_vector);
create index community_activity on crow_private.community_threads(activity_at desc) where status='visible';
create index community_reply_thread on crow_private.community_replies(thread,created_at);
create index recruitment_search on crow_private.recruitment using gin(search_vector);
create index recruitment_deadline on crow_private.recruitment(closes) where status='verified';
do $$ declare t text; begin
 foreach t in array array['community_threads','community_replies','community_votes','community_saves','community_staff',
 'community_reports','community_audit','recruitment','recruitment_saves','notification_preferences','community_notice_keys','search_recent'] loop
 execute format('alter table crow_private.%I enable row level security',t);
 execute format('revoke all on crow_private.%I from public,anon,authenticated',t);
 end loop;
end $$;
create function crow_private.phase8_can(u uuid,s text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from crow_private.community_staff where user_id=u and scope=s)
$$;
create function crow_private.phase8_notice(u uuid,k text,ref text,ttl text,msg text,url text) returns void
language plpgsql security definer set search_path='' as $$ begin
 if exists(select from crow_private.notification_preferences where user_id=u and k=any(disabled))
 or not exists(select from public.profiles where id=u and account_status='active') then return; end if;
 insert into crow_private.community_notice_keys values(u,k,ref) on conflict do nothing;
 if found then insert into public.notifications(user_id,category,title,body,action_url) values(u,k,ttl,msg,url); end if;
end $$;
revoke all on function crow_private.phase8_can(uuid,text),crow_private.phase8_notice(uuid,text,text,text,text,text) from public,anon,authenticated;
create function public.crow_community(action text,p jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
#variable_conflict use_column
declare u uuid:=crow_private.actor(); t crow_private.community_threads; r crow_private.community_replies;
 j crow_private.recruitment; idv uuid; target uuid; recipient uuid; v text; result jsonb; k text; ev record;
begin
 if action in ('thread_create','reply_create','report','job_submit') then
  perform pg_advisory_xact_lock(hashtextextended(u::text,814));
 end if;
 if action='thread_create' then
  if (select count(*) from crow_private.community_threads where author=u and created_at>now()-interval '1 hour')>=10
  then raise exception 'Posting limit reached'; end if;
  if exists(select from crow_private.community_threads where author=u and lower(btrim(body))=lower(btrim(p->>'body'))
   and created_at>now()-interval '1 day') or length(coalesce(p->>'body',''))-length(replace(coalesce(p->>'body',''),'https://',''))>24
  then raise exception 'Duplicate or excessive links'; end if;
  v:=nullif(p->>'attachment','');
  if v is not null and coalesce((p->>'anonymous')::boolean,false) then
   raise exception 'Anonymous posts cannot include identity-bearing storage paths'; end if;
  if v is not null and not coalesce((p->>'attachmentRights')::boolean,false) then
   raise exception 'Attachment rights confirmation required'; end if;
  if v is not null and (split_part(v,'/',1)<>u::text or v !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]pdf$' or not exists
   (select from storage.objects where bucket_id='crow-community-pdfs' and name=v))
  then raise exception 'Attachment denied' using errcode='42501'; end if;
  insert into crow_private.community_threads(author,title,body,exam,subject,topic,language,kind,anonymous,attachment)
  values(u,p->>'title',p->>'body',p->>'exam',p->>'subject',p->>'topic',p->>'language',p->>'kind',
   coalesce((p->>'anonymous')::boolean,false),v) returning id into idv;
  return to_jsonb(idv);
 elsif action='reply_create' then
  select * into strict t from crow_private.community_threads where id=(p->>'thread')::uuid and status='visible';
  if (select count(*) from crow_private.community_replies where author=u and created_at>now()-interval '1 hour')>=40
  then raise exception 'Reply limit reached'; end if;
  if exists(select from crow_private.community_replies where author=u and lower(btrim(body))=lower(btrim(p->>'body'))
   and created_at>now()-interval '1 day') then raise exception 'Duplicate reply'; end if;
  target:=nullif(p->>'parent','')::uuid;
  if target is not null and not exists(select from crow_private.community_replies where id=target and thread=t.id and status='visible')
  then raise exception 'Reply unavailable'; end if;
  insert into crow_private.community_replies(thread,author,parent,body,anonymous)
  values(t.id,u,target,p->>'body',coalesce((p->>'anonymous')::boolean,false)) returning id into idv;
  update crow_private.community_threads set activity_at=now() where id=t.id;
  if t.author<>u then perform crow_private.phase8_notice(t.author,'discussion_reply',idv::text,'Discussion reply',t.title,'/qa?thread='||t.id); end if;
  if target is not null then
   select author into recipient from crow_private.community_replies where id=target;
   if recipient<>u and recipient<>t.author then
    perform crow_private.phase8_notice(recipient,'discussion_reply',idv::text,'Reply to your comment',t.title,'/qa?thread='||t.id);
   end if;
  end if;
  return to_jsonb(idv);
 elsif action='accept' then
  select * into strict r from crow_private.community_replies where id=(p->>'reply')::uuid and status='visible' and parent is null;
  select * into strict t from crow_private.community_threads where id=r.thread and status='visible' for update;
  if t.author<>u then raise exception 'Owner required' using errcode='42501'; end if;
  update crow_private.community_threads set accepted=r.id,activity_at=now() where id=t.id;
  if r.author<>u then perform crow_private.phase8_notice(r.author,'accepted_answer',t.id::text||':'||r.id,'Answer accepted',t.title,'/qa?thread='||t.id); end if;
 elsif action='vote' then
  select * into strict r from crow_private.community_replies where id=(p->>'reply')::uuid and status='visible';
  if r.author=u or not exists(select from crow_private.community_threads where id=r.thread and status='visible')
  then raise exception 'Vote denied' using errcode='42501'; end if;
  if coalesce((p->>'enabled')::boolean,false) then insert into crow_private.community_votes values(r.id,u) on conflict do nothing;
  else delete from crow_private.community_votes where reply=r.id and voter=u; end if;
 elsif action='save' then
  select * into strict t from crow_private.community_threads where id=(p->>'thread')::uuid and status='visible';
  if coalesce((p->>'enabled')::boolean,false) then insert into crow_private.community_saves values(t.id,u) on conflict do nothing;
  else delete from crow_private.community_saves where thread=t.id and user_id=u; end if;
 elsif action='report' then
  k:=p->>'type'; target:=(p->>'id')::uuid;
  if not ((k in ('thread','copyright') and exists(select from crow_private.community_threads where id=target and status='visible'))
   or (k='reply' and exists(select from crow_private.community_replies where id=target and status='visible'))
   or (k='recruitment' and exists(select from crow_private.recruitment where id=target and status='verified')))
  then raise exception 'Report target unavailable'; end if;
  if (select count(*) from crow_private.community_reports where reporter=u and created_at>now()-interval '1 hour')>=15 then raise exception 'Report limit reached'; end if;
  insert into crow_private.community_reports(reporter,target_type,target,reason) values(u,k,target,p->>'reason') on conflict do nothing;
 elsif action='job_submit' then
  if (select count(*) from crow_private.recruitment where author=u and created_at>now()-interval '1 day')>=10 then raise exception 'Submission limit reached'; end if;
  insert into crow_private.recruitment(author,organization,title,notice,category,published,opens,closes,details,official_url,application_url)
  values(u,p->>'organization',p->>'title',p->>'notice',p->>'category',(p->>'published')::date,
   (p->>'opens')::date,(p->>'closes')::date,coalesce(p->'details','{}'),nullif(p->>'official_url',''),nullif(p->>'application_url','')) returning id into idv;
  return to_jsonb(idv);
 elsif action='job_verify' then
  if not crow_private.phase8_can(u,'recruitment') then raise exception 'Verification denied' using errcode='42501'; end if;
  select * into strict j from crow_private.recruitment where id=(p->>'id')::uuid for update;
  if j.author=u or j.status<>'submitted' or j.official_url is null or length(btrim(coalesce(p->>'reason','')))<5
  then raise exception 'Independent source verification required'; end if;
  v:=p->>'decision'; if v not in ('verified','rejected') then raise exception 'Invalid decision'; end if;
  update crow_private.recruitment set status=v,verified_at=case when v='verified' then now() end,verified_by=u where id=j.id;
  insert into crow_private.community_audit(actor,action,target,reason) values(u,'job_'||v,j.id,p->>'reason');
 elsif action='job_update' then
  if not crow_private.phase8_can(u,'recruitment') then raise exception 'Verification denied' using errcode='42501'; end if;
  select * into strict j from crow_private.recruitment where id=(p->>'id')::uuid and status='verified' for update;
  if j.author=u or length(btrim(coalesce(p->>'reason','')))<5 or nullif(p->>'official_url','') is null
  then raise exception 'Independent source verification required'; end if;
  update crow_private.recruitment set published=(p->>'published')::date,opens=(p->>'opens')::date,
   closes=(p->>'closes')::date,details=p->'details',official_url=p->>'official_url',
   application_url=nullif(p->>'application_url',''),verified_at=now(),verified_by=u where id=j.id;
  insert into crow_private.community_audit(actor,action,target,reason) values(u,'job_update',j.id,p->>'reason');
  for recipient in select user_id from crow_private.recruitment_saves where listing=j.id loop
   perform crow_private.phase8_notice(recipient,'job_update',j.id::text||':'||txid_current()::text,'Verified recruitment update',j.title,'/jobs?id='||j.id);
  end loop;
 elsif action='job_save' then
  select * into strict j from crow_private.recruitment where id=(p->>'id')::uuid and status='verified';
  if p->>'state'='none' then delete from crow_private.recruitment_saves where listing=j.id and user_id=u;
  else insert into crow_private.recruitment_saves values(j.id,u,p->>'state')
   on conflict(listing,user_id) do update set state=excluded.state; end if;
 elsif action='moderate' then
  if not crow_private.phase8_can(u,'moderation') or length(btrim(coalesce(p->>'reason','')))<5
  then raise exception 'Moderation denied' using errcode='42501'; end if;
  target:=(p->>'id')::uuid; k:=p->>'type';
  if not ((k='thread' and exists(select from crow_private.community_threads where id=target))
   or (k='reply' and exists(select from crow_private.community_replies where id=target))
   or (k='recruitment' and exists(select from crow_private.recruitment where id=target)))
  then raise exception 'Target unavailable'; end if;
  if k='thread' then update crow_private.community_threads set status='hidden' where id=target;
  elsif k='reply' then
   update crow_private.community_replies set status='hidden' where id=target;
   update crow_private.community_threads set accepted=null where accepted=target;
  elsif k='recruitment' then update crow_private.recruitment set status='removed' where id=target;
  else raise exception 'Invalid target'; end if;
  update crow_private.community_reports cr set status='resolved' where cr.target=(p->>'id')::uuid and cr.target_type=k;
  insert into crow_private.community_audit(actor,action,target,reason) values(u,'hide_'||k,target,p->>'reason');
 elsif action in ('restrict','restore') then
  if not crow_private.phase8_can(u,'restrictions') or length(btrim(coalesce(p->>'reason','')))<5
  then raise exception 'Restriction denied' using errcode='42501'; end if;
  target:=(p->>'id')::uuid;
  if target=u or exists(select from public.user_roles where user_id=target and role_code='platform_admin')
  then raise exception 'Protected account' using errcode='42501'; end if;
  update public.profiles set account_status=case when action='restrict' then 'suspended' else 'active' end
   where id=target and account_status=case when action='restrict' then 'active' else 'suspended' end;
  if not found then raise exception 'Account unavailable'; end if;
  insert into crow_private.community_audit(actor,action,target,reason) values(u,action,target,p->>'reason');
 elsif action='verify_identity' then
  if not crow_private.phase8_can(u,'verification') or length(btrim(coalesce(p->>'reason','')))<5
  then raise exception 'Verification denied' using errcode='42501'; end if;
  target:=(p->>'id')::uuid; v:=p->>'decision'; k:=p->>'type';
  if v not in ('approved','rejected') or target=u then raise exception 'Invalid review'; end if;
  if k='creator' then
   update public.creator_profiles set verification_status=case when v='approved' then 'verified' else 'unverified' end
    where user_id=target and verification_status='pending';
  elsif k='institute' then
   if crow_private.academy_admin(target,u) or exists(select from public.institutes where id=target and created_by=u)
   then raise exception 'Self review denied'; end if;
   if v='approved' and not exists(select from crow_private.academy_verification_documents where institute_id=target)
   then raise exception 'Verification evidence required'; end if;
   update public.institutes set verification_status=case when v='approved' then 'verified' else 'rejected' end
    where id=target and verification_status='pending';
   if not found then raise exception 'Pending review unavailable'; end if;
   insert into crow_private.academy_reviews_queue(institute_id,state,reviewer,note) values(target,v,u,p->>'reason');
  else raise exception 'Invalid review type'; end if;
  if not found then raise exception 'Pending review unavailable'; end if;
  insert into crow_private.community_audit(actor,action,target,reason) values(u,'verify_'||k||'_'||v,target,p->>'reason');
 elsif action='preferences' then
  insert into crow_private.notification_preferences(user_id,disabled)
  values(u,array(select jsonb_array_elements_text(coalesce(p->'disabled','[]'))))
  on conflict(user_id) do update set disabled=excluded.disabled;
 elsif action='sync' then
  -- Delivery is deduplicated and generated on authenticated app visits.
  for ev in select b.id,b.title from public.daily_briefings b join public.briefing_follows f on f.creator_id=b.creator_id
   join public.profiles a on a.id=b.creator_id where f.learner_id=u and b.status='published'
   and a.account_status='active' and b.published_at>now()-interval '7 days' order by b.published_at desc limit 30 loop
   perform crow_private.phase8_notice(u,'creator_announcement',ev.id::text,'New creator briefing',ev.title,'/briefings/'||ev.id);
  end loop;
  for ev in select s.id,s.title from public.learning_sessions s where s.status='open'
   and s.starts_at between now() and now()+interval '1 day' and
   (exists(select from crow_private.learning_bookings b where b.session_id=s.id and b.learner_id=u and b.status='confirmed')
    or crow_private.market_access(u,'session',s.id)) limit 30 loop
   perform crow_private.phase8_notice(u,'upcoming_session',ev.id::text,'Upcoming session',ev.title,'/classrooms/'||ev.id);
  end loop;
  for ev in select a.id from crow_private.academy_announcements a join crow_private.academy_enrolments e on e.batch_id=a.batch_id
   where e.student_id=u and e.status='confirmed' and e.valid_until>=(now() at time zone 'Asia/Kolkata')::date
   and a.created_at>now()-interval '7 days' limit 30 loop
   perform crow_private.phase8_notice(u,'academy_announcement',ev.id::text,'Academy announcement','An enrolled batch has an update.','/my-courses');
  end loop;
  for j in select q.* from crow_private.recruitment q join crow_private.recruitment_saves s on s.listing=q.id
   where s.user_id=u and q.status='verified' and s.state in ('interested','applied')
   and q.closes between (now() at time zone 'Asia/Kolkata')::date and (now() at time zone 'Asia/Kolkata')::date+3 loop
   perform crow_private.phase8_notice(u,'job_deadline',j.id::text||':'||j.closes,'Application deadline',j.title,'/jobs?id='||j.id);
  end loop;
 elsif action='recent' then
  v:=btrim(p->>'term'); if length(v) between 2 and 120 then
   insert into crow_private.search_recent values(u,v,now()) on conflict(user_id,term) do update set used_at=now(); end if;
 elsif action='clear_recent' then delete from crow_private.search_recent where user_id=u;
 elsif action='read' then
  select coalesce(jsonb_agg(x),'[]') into result from (
   select t.id,t.title,t.body,t.exam,t.subject,t.topic,t.language,t.kind,t.anonymous,t.created_at,t.activity_at,
    case when t.anonymous then 'Anonymous aspirant' else coalesce(c.display_handle,'CROW learner') end author,
    t.author=u as mine,t.accepted,t.attachment is not null as has_attachment,
    exists(select from crow_private.community_saves s where s.thread=t.id and s.user_id=u) saved,
    (select count(*) from crow_private.community_replies r where r.thread=t.id and r.status='visible') replies
   from crow_private.community_threads t left join public.creator_profiles c on c.user_id=t.author
   where t.status='visible' and exists(select from public.profiles a where a.id=t.author and a.account_status='active')
    and (p->>'thread' is null or t.id=(p->>'thread')::uuid)
    and (coalesce(p->>'exam','')='' or t.exam=p->>'exam')
    and (coalesce(p->>'subject','')='' or t.subject=p->>'subject')
    and (coalesce(p->>'language','')='' or t.language=p->>'language')
    and (coalesce(p->>'topic','')='' or t.topic ilike '%'||(p->>'topic')||'%')
    and (coalesce(p->>'q','')='' or t.search_vector @@ websearch_to_tsquery('simple',left(p->>'q',120)))
    and (not coalesce((p->>'saved')::boolean,false) or exists(select from crow_private.community_saves s where s.thread=t.id and s.user_id=u))
    and (not coalesce((p->>'unanswered')::boolean,false) or not exists(select from crow_private.community_replies r where r.thread=t.id and r.status='visible' and r.parent is null))
   order by t.activity_at desc,t.id limit 100 offset least(10000,greatest(0,coalesce((p->>'offset')::integer,0)))
  ) x; return result;
 elsif action='replies' then
  target:=(p->>'thread')::uuid;
  select coalesce(jsonb_agg(x),'[]') into result from (
   select r.id,r.parent,r.body,r.created_at,r.author=u as mine,
    case when r.anonymous then 'Anonymous aspirant' else coalesce(c.display_handle,'CROW learner') end author,
    (select count(*) from crow_private.community_votes v where v.reply=r.id) votes,
    exists(select from crow_private.community_votes v where v.reply=r.id and v.voter=u) voted
   from crow_private.community_replies r join crow_private.community_threads t on t.id=r.thread
   left join public.creator_profiles c on c.user_id=r.author where r.thread=target and r.status='visible' and t.status='visible'
   and exists(select from public.profiles a where a.id=r.author and a.account_status='active')
   and exists(select from public.profiles a where a.id=t.author and a.account_status='active')
   order by r.created_at limit 200) x; return result;
 elsif action='attachment' then
  select * into strict t from crow_private.community_threads where id=(p->>'thread')::uuid and status='visible';
  if t.attachment is null then raise exception 'Attachment unavailable'; end if; return to_jsonb(t.attachment);
 elsif action='jobs' then
  select coalesce(jsonb_agg(x),'[]') into result from (
   select j.id,j.organization,j.title,j.notice,j.category,j.published,j.opens,j.closes,j.details,j.official_url,
    case when j.status='verified' then j.application_url end application_url,j.status,j.verified_at,s.state
   from crow_private.recruitment j left join crow_private.recruitment_saves s on s.listing=j.id and s.user_id=u
   where j.status='verified' or j.author=u order by j.published desc limit 100) x; return result;
 elsif action='staff' then
  if not exists(select from crow_private.community_staff where user_id=u) then raise exception 'Staff access denied' using errcode='42501'; end if;
  return jsonb_build_object('scopes',coalesce((select jsonb_agg(scope) from crow_private.community_staff where user_id=u),'[]'),
   'reports',case when crow_private.phase8_can(u,'moderation') then coalesce((select jsonb_agg(x) from
    (select id,target_type,target,reason,status from crow_private.community_reports order by created_at desc limit 100) x),'[]') else '[]' end,
   'jobs',case when crow_private.phase8_can(u,'recruitment') then coalesce((select jsonb_agg(x) from
    (select id,title,organization,official_url,application_url,details,published,opens,closes,status from crow_private.recruitment
     where status in ('submitted','verified') order by created_at desc limit 100) x),'[]') else '[]' end,
   'verification',case when crow_private.phase8_can(u,'verification') then jsonb_build_object(
    'creators',coalesce((select jsonb_agg(x) from (select user_id id,display_handle,verification_notes from public.creator_profiles where verification_status='pending' limit 100) x),'[]'),
    'institutes',coalesce((select jsonb_agg(x) from (select i.id,i.name,coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'title',d.title))
     from crow_private.academy_verification_documents v join public.study_documents d on d.id=v.document_id
     where v.institute_id=i.id),'[]') documents from public.institutes i where i.verification_status='pending' limit 100) x),'[]')) else '{}' end,
   'audit',case when crow_private.phase8_can(u,'moderation') or crow_private.phase8_can(u,'verification') or crow_private.phase8_can(u,'recruitment') or crow_private.phase8_can(u,'restrictions') then coalesce((select jsonb_agg(x) from
    (select action,target,reason,created_at from crow_private.community_audit a where
     (a.action like 'hide_%' and crow_private.phase8_can(u,'moderation')) or
     (a.action like 'job_%' and crow_private.phase8_can(u,'recruitment')) or
     (a.action like 'verify_%' and crow_private.phase8_can(u,'verification')) or
     (a.action in ('restrict','restore') and crow_private.phase8_can(u,'restrictions'))
     order by created_at desc limit 100) x),'[]') else '[]' end);
 elsif action='settings' then
  return jsonb_build_object('disabled',coalesce((select to_jsonb(disabled) from crow_private.notification_preferences where user_id=u),'[]'),
   'recent',coalesce((select jsonb_agg(term order by used_at desc) from
    (select term,used_at from crow_private.search_recent where user_id=u order by used_at desc limit 10) x),'[]'));
 else raise exception 'Unknown action'; end if;
 return '{"ok":true}';
end $$;
revoke all on function public.crow_community(text,jsonb) from public,anon,authenticated;
grant execute on function public.crow_community(text,jsonb) to authenticated;
create function public.crow_phase8_review_document(u uuid,i uuid,d uuid) returns text
language plpgsql stable security definer set search_path='' as $$
declare path text;
begin
 perform crow_private.live_actor(u);
 if not crow_private.phase8_can(u,'verification') or crow_private.academy_admin(i,u)
 or exists(select from public.institutes where id=i and created_by=u)
 then raise exception 'Review denied' using errcode='42501'; end if;
 select s.object_key into path from crow_private.academy_verification_documents v
 join public.study_documents s on s.id=v.document_id join public.institutes n on n.id=v.institute_id
 where v.institute_id=i and v.document_id=d and n.verification_status='pending';
 if path is null then raise exception 'Document unavailable' using errcode='42501'; end if;
 return path;
end $$;
revoke all on function public.crow_phase8_review_document(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.crow_phase8_review_document(uuid,uuid,uuid) to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('crow-community-pdfs','crow-community-pdfs',false,5242880,array['application/pdf']);
create function public.crow_community_file_allowed(n text,op text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare u uuid;
begin
 begin u:=crow_private.actor(); exception when insufficient_privilege then return false; end;
 if n !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]pdf$' then return false; end if;
 if op='insert' then return split_part(n,'/',1)=u::text; end if;
 if op='delete' then return split_part(n,'/',1)=u::text and not exists
  (select from crow_private.community_threads where attachment=n); end if;
 return split_part(n,'/',1)=u::text or exists
  (select from crow_private.community_threads t join public.profiles p on p.id=t.author
   where t.attachment=n and t.status='visible' and p.account_status='active');
end $$;
revoke all on function public.crow_community_file_allowed(text,text) from public,anon,authenticated;
grant execute on function public.crow_community_file_allowed(text,text) to anon,authenticated;
-- Restrictive guard prevents existing permissive storage policies bypassing this bucket.
create policy crow_community_storage_guard on storage.objects as restrictive for all to public
 using(bucket_id<>'crow-community-pdfs' or (auth.uid() is not null and public.crow_community_file_allowed(name,'read')))
 with check(bucket_id<>'crow-community-pdfs' or (auth.uid() is not null and public.crow_community_file_allowed(name,'insert')));
create policy crow_community_storage_select on storage.objects for select to authenticated
 using(bucket_id='crow-community-pdfs' and public.crow_community_file_allowed(name,'read'));
create policy crow_community_storage_insert on storage.objects for insert to authenticated
 with check(bucket_id='crow-community-pdfs' and public.crow_community_file_allowed(name,'insert'));
create policy crow_community_storage_delete on storage.objects for delete to authenticated
 using(bucket_id='crow-community-pdfs' and public.crow_community_file_allowed(name,'delete'));
create policy crow_community_storage_delete_guard on storage.objects as restrictive for delete to public
 using(bucket_id<>'crow-community-pdfs' or public.crow_community_file_allowed(name,'delete'));
create policy crow_community_storage_update_guard on storage.objects as restrictive for update to public
 using(bucket_id<>'crow-community-pdfs') with check(bucket_id<>'crow-community-pdfs');

-- The projection is evaluated at query time so unpublishing and suspension take effect immediately.
-- No private preparation, answer keys, file paths or tenant-only records enter this view.
create view crow_private.phase8_search as
 select 'briefings'::text category,b.id::text id,b.title,b.description,b.exam,b.subject,b.topic,b.language,
  null::text difficulty,'free'::text price,'recorded'::text mode,b.published_at published,
  '/briefings/'||b.id path from public.daily_briefings b join public.profiles p on p.id=b.creator_id
  where b.status='published' and p.account_status='active'
 union all
 select 'rooms',r.id::text,r.title,r.description,r.exam,r.subject,r.topic,r.language,null,'free',
  case when r.status='live' then 'live' else 'upcoming' end,coalesce(r.started_at,r.scheduled_at,r.created_at),
  '/study-rooms/'||r.id from public.live_study_rooms r join public.profiles p on p.id=r.creator_id
  where r.status in ('live','scheduled') and p.account_status='active'
 union all
 select 'hourly',s.id::text,s.title,s.description,s.exam,s.subject,s.topic,s.language,s.difficulty,
  case when s.price_inr=0 then 'free' else 'paid' end,'upcoming',s.created_at,'/hourly-learning/'||s.id
  from public.learning_sessions s join public.profiles p on p.id=s.teacher_id
  where s.status='open' and s.starts_at>now() and s.institute_id is null and p.account_status='active'
 union all
 select case when o.category in ('mentorship','package') then 'mentorship'
  when o.category in ('assessment','test_series') then 'assessments' else 'resources' end,
  o.id::text,o.title,o.description,o.exam,o.subject,o.topic,o.language,o.difficulty,
  case when o.price_paise=0 then 'free' else 'paid' end,'recorded',o.created_at,'/market/offers/'||o.id
  from crow_private.market_offers o join public.profiles p on p.id=o.seller_id
  where o.status='published' and p.account_status='active'
   and o.category in ('pdf','formula','revision','question_bank','pyq','roadmap','timetable','package','mentorship','assessment','test_series')
   and coalesce((crow_private.market_source(o)->>'valid')::boolean,false)
 union all
 select 'academies',i.id::text,i.name,i.description,null,null,null,null,null,'free','profile',i.created_at,
  '/academies/'||i.slug from public.institutes i join public.profiles p on p.id=i.created_by
  where i.verification_status='verified' and p.account_status='active'
 union all
 select 'courses',c.id::text,c.title,c.description,null,null,null,c.language,c.difficulty,
  case when c.price_inr=0 then 'free' else 'paid' end,'recorded',c.created_at,'/academies/'||i.slug
  from crow_private.academy_courses c join public.institutes i on i.id=c.institute_id
  join public.profiles p on p.id=i.created_by where c.status='published' and i.verification_status='verified' and p.account_status='active'
 union all
 select 'assessments',a.id::text,a.title,a.description,a.exam,a.subject,null,null,null,'free','recorded',
  a.created_at,'/assessments' from crow_private.assessments a join public.profiles p on p.id=a.owner_id
  where a.status='published' and a.session_id is null and p.account_status='active'
   and not exists(select from crow_private.academy_assessments x where x.assessment_id=a.id)
   and not exists(select from crow_private.market_offers o where o.source_id=a.id and o.category in ('assessment','test_series'))
 union all
 select 'creators',c.display_handle,c.display_handle,c.bio,null,null,null,null,null,'free','profile',
  p.created_at,'/creators/'||c.display_handle from public.creator_profiles c join public.profiles p on p.id=c.user_id
  where p.account_status='active'
 union all
 select 'community',t.id::text,t.title,t.body,t.exam,t.subject,t.topic,t.language,null,'free','discussion',
  t.activity_at,'/qa?thread='||t.id from crow_private.community_threads t join public.profiles p on p.id=t.author
  where t.status='visible' and p.account_status='active'
 union all
 select 'jobs',j.id::text,j.title,j.organization,null,null,j.category,null,null,'free','notice',j.verified_at,
  '/jobs?id='||j.id from crow_private.recruitment j where j.status='verified';
revoke all on crow_private.phase8_search from public,anon,authenticated;
create index briefing_phase8_fts on public.daily_briefings using gin
 (to_tsvector('simple',coalesce(title,'')||' '||coalesce(description,'')||' '||coalesce(topic,''))) where status='published';
create index room_phase8_fts on public.live_study_rooms using gin
 (to_tsvector('simple',coalesce(title,'')||' '||coalesce(description,'')||' '||coalesce(topic,'')));
create index market_phase8_fts on crow_private.market_offers using gin
 (to_tsvector('simple',coalesce(title,'')||' '||coalesce(description,'')||' '||coalesce(topic,''))) where status='published';
create index learning_phase8_fts on public.learning_sessions using gin
 (to_tsvector('simple',coalesce(title,'')||' '||coalesce(description,'')||' '||coalesce(topic,''))) where status='open';
create index course_phase8_fts on crow_private.academy_courses using gin
 (to_tsvector('simple',coalesce(title,'')||' '||coalesce(description,'')||' '||'')) where status='published';
create index assessment_phase8_fts on crow_private.assessments using gin
 (to_tsvector('simple',coalesce(title,'')||' '||coalesce(description,'')||' '||'')) where status='published';
create index thread_phase8_fts on crow_private.community_threads using gin
 (to_tsvector('simple',coalesce(title,'')||' '||coalesce(body,'')||' '||coalesce(topic,''))) where status='visible';
create function public.crow_search(q text,f jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); term text:=btrim(coalesce(q,'')); result jsonb; query tsquery; tail text; prefix text;
begin
 if length(term)<2 or length(term)>120 then return '[]'; end if;
 query:=websearch_to_tsquery('simple',term);
 if term ~ '^[[:alnum:] ]+$' then
  tail:=substring(term from '([[:alnum:]]+)$');
  if tail is not null then
   prefix:=btrim(left(term,length(term)-length(tail)));
   query:=to_tsquery('simple',tail||':*');
   if prefix<>'' then query:=plainto_tsquery('simple',prefix)&&query; end if;
  end if;
 end if;
 select coalesce(jsonb_agg(to_jsonb(x) - 'rank'),'[]') into result from (
  select d.*,ts_rank_cd(to_tsvector('simple',coalesce(d.title,'')||' '||coalesce(d.description,'')||' '||coalesce(d.topic,'')),
   query) rank
  from crow_private.phase8_search d
  where to_tsvector('simple',coalesce(d.title,'')||' '||coalesce(d.description,'')||' '||coalesce(d.topic,'')) @@ query
   and (coalesce(f->>'category','')='' or d.category=f->>'category')
   and (coalesce(f->>'exam','')='' or d.exam=f->>'exam')
   and (coalesce(f->>'subject','')='' or d.subject=f->>'subject')
   and (coalesce(f->>'topic','')='' or d.topic ilike '%'||(f->>'topic')||'%')
   and (coalesce(f->>'language','')='' or d.language=f->>'language')
   and (coalesce(f->>'price','')='' or d.price=f->>'price')
   and (coalesce(f->>'difficulty','')='' or d.difficulty=f->>'difficulty')
   and (coalesce(f->>'mode','')='' or d.mode=f->>'mode')
   and (coalesce(f->>'after','')='' or d.published >= (f->>'after')::date)
   and (coalesce(f->>'before','')='' or d.published < (f->>'before')::date+1)
  order by rank desc,d.published desc nulls last,d.title limit 100
 ) x; return result;
end $$;
revoke all on function public.crow_search(text,jsonb) from public,anon,authenticated;
grant execute on function public.crow_search(text,jsonb) to authenticated;
commit;
