-- Phase 5: marketplace and reusable classroom. Apply after 009 with approval.
begin;
create table public.learning_sessions (
 id uuid primary key default gen_random_uuid(),
 teacher_id uuid not null references public.profiles(id),
 institute_id uuid references public.institutes(id),
 membership_id uuid references public.institute_members(id),
 title text not null check(length(title) between 3 and 140),
 description text not null check(length(description) between 1 and 3000),
 exam text not null references public.exams(slug), subject text not null references public.subjects(slug),
 topic text not null check(length(topic) between 1 and 160), language text not null references public.languages(code),
 objectives text not null check(length(objectives) between 1 and 2000),
 difficulty text not null check(difficulty in ('introductory','intermediate','advanced')),
 prerequisites text not null default '' check(length(prerequisites)<=2000),
 format text not null check(format in ('individual','group')),
 starts_at timestamptz not null, duration_minutes integer not null check(duration_minutes between 15 and 240),
 price_inr numeric(10,2) not null check(price_inr>=0),
 capacity integer not null check(capacity between 1 and 50),
 materials jsonb not null default '[]' check(jsonb_typeof(materials)='array' and jsonb_array_length(materials)<=10),
 status text not null default 'open' check(status in ('open','cancelled','completed')),
 classroom_state text not null default 'scheduled' check(classroom_state in ('scheduled','live','ended')),
 created_at timestamptz not null default now(),
 check(format<>'individual' or capacity=1),
 check((institute_id is null)=(membership_id is null))
);
create index learning_discovery on public.learning_sessions(status,starts_at,exam,subject);
create index learning_teacher on public.learning_sessions(teacher_id,starts_at);
create table crow_private.learning_bookings (
 session_id uuid references public.learning_sessions(id), learner_id uuid references public.profiles(id),
 status text not null check(status in ('confirmed','test_pending','cancelled')),
 created_at timestamptz not null default now(), primary key(session_id,learner_id)
);
create table crow_private.class_members (
 session_id uuid references public.learning_sessions(id), user_id uuid references public.profiles(id),
 publishing boolean not null default false, annotating boolean not null default false, hand boolean not null default false,
 removed boolean not null default false, joined_at timestamptz, left_at timestamptz,
 primary key(session_id,user_id)
);
create table crow_private.class_documents (
 session_id uuid references public.learning_sessions(id), document_id uuid references public.study_documents(id),
 primary key(session_id,document_id)
);
create table crow_private.class_presentation (
 session_id uuid primary key references public.learning_sessions(id), document_id uuid not null references public.study_documents(id),
 page integer not null check(page between 1 and 10000), zoom integer not null check(zoom between 50 and 200),
 foreign key(session_id,document_id) references crow_private.class_documents(session_id,document_id)
);
create table crow_private.class_attendance (
 id uuid primary key default gen_random_uuid(), session_id uuid not null references public.learning_sessions(id),
 user_id uuid not null references public.profiles(id), joined_at timestamptz not null, left_at timestamptz,
 check(left_at is null or left_at>=joined_at)
);
create unique index class_attendance_open on crow_private.class_attendance(session_id,user_id) where left_at is null;
create table crow_private.class_messages (
 id uuid primary key default gen_random_uuid(), session_id uuid not null references public.learning_sessions(id),
 user_id uuid not null references public.profiles(id), kind text not null check(kind in ('chat','question')),
 body text not null check(length(body) between 1 and 2000), created_at timestamptz not null default now()
);
create index class_messages_session on crow_private.class_messages(session_id,created_at);
create table crow_private.class_board (
 id uuid primary key default gen_random_uuid(), session_id uuid not null references public.learning_sessions(id),
 author_id uuid not null references public.profiles(id), page integer not null check(page between 1 and 100),
 operation jsonb not null check(jsonb_typeof(operation)='object' and length(operation::text)<=20000),
 removed boolean not null default false, created_at timestamptz not null default now()
);
create index class_board_session on crow_private.class_board(session_id,page,created_at);
create table crow_private.class_events (
 event_id text primary key, session_id uuid not null references public.learning_sessions(id),
 event_time bigint not null, subject text not null
);
create table crow_private.learning_feedback (
 session_id uuid references public.learning_sessions(id), learner_id uuid references public.profiles(id),
 rating integer not null check(rating between 1 and 5), body text not null default '' check(length(body)<=1000),
 primary key(session_id,learner_id)
);
do $$ declare t text; begin
 foreach t in array array['public.learning_sessions','crow_private.learning_bookings','crow_private.class_members',
 'crow_private.class_documents','crow_private.class_presentation','crow_private.class_attendance','crow_private.class_messages','crow_private.class_board','crow_private.class_events','crow_private.learning_feedback'] loop
 execute 'alter table '||t||' enable row level security';
 execute 'revoke all on '||t||' from public,anon,authenticated';
 end loop;
end $$;

create function crow_private.learning_teacher(s public.learning_sessions, uid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select uid is not null and s.teacher_id=uid and
 case when s.institute_id is null then exists(select from public.user_roles where user_id=uid and role_code='individual_creator')
 else exists(select from public.institute_members m where m.id=s.membership_id and m.institute_id=s.institute_id
   and m.user_id=uid and m.member_role='institute_faculty' and m.status='active'
   and (cardinality(m.assigned_subjects)=0 or s.subject=any(m.assigned_subjects))) end
$$;
create function crow_private.class_access(s public.learning_sessions, uid uuid) returns text
language plpgsql stable security definer set search_path='' as $$
begin
 perform crow_private.live_actor(uid);
 if crow_private.learning_teacher(s,uid) then return 'teacher'; end if;
 if exists(select from crow_private.learning_bookings b where b.session_id=s.id and b.learner_id=uid and b.status='confirmed')
 and not exists(select from crow_private.class_members m where m.session_id=s.id and m.user_id=uid and m.removed)
 and s.status='open' and s.classroom_state<>'ended' then return 'student'; end if;
 raise exception 'Classroom access denied' using errcode='42501';
end $$;
create function public.crow_learning_create(p jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); result uuid; material jsonb;
begin
 if jsonb_typeof(coalesce(p->'materials','[]'::jsonb))<>'array' then raise exception 'Invalid materials'; end if;
 for material in select * from jsonb_array_elements(coalesce(p->'materials','[]'::jsonb)) loop
 if coalesce(material->>'url','') !~ '^https://[^[:space:]]+$' or length(material::text)>2200
 then raise exception 'Materials must be explicitly shared HTTPS links'; end if;
 end loop;
 if (p->>'startsAt')::timestamptz <= now() then raise exception 'Session must be in the future'; end if;
 insert into public.learning_sessions(teacher_id,title,description,exam,subject,topic,language,objectives,difficulty,
 prerequisites,format,starts_at,duration_minutes,price_inr,capacity,materials)
 values(u,trim(p->>'title'),trim(p->>'description'),p->>'exam',p->>'subject',trim(p->>'topic'),p->>'language',
 trim(p->>'objectives'),p->>'difficulty',coalesce(p->>'prerequisites',''),p->>'format',(p->>'startsAt')::timestamptz,
 (p->>'durationMinutes')::integer,(p->>'priceInr')::numeric,(p->>'capacity')::integer,coalesce(p->'materials','[]'))
 returning id into result;
 if jsonb_typeof(coalesce(p->'documentIds','[]'))<>'array' or jsonb_array_length(coalesce(p->'documentIds','[]'))>5 then raise exception 'Invalid documents'; end if;
 insert into crow_private.class_documents(session_id,document_id)
 select result,d.id from public.study_documents d where d.user_id=u and d.id in
 (select value::uuid from jsonb_array_elements_text(coalesce(p->'documentIds','[]')));
 if (select count(*) from crow_private.class_documents where session_id=result)<>jsonb_array_length(coalesce(p->'documentIds','[]'))
 then raise exception 'Document ownership required' using errcode='42501'; end if;
 return result;
end $$;
create function public.crow_learning_list(p_id uuid default null,p_mine boolean default false) returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 return query select (to_jsonb(s)-'materials')||jsonb_build_object('handle',c.display_handle,
 'booking',(select b.status from crow_private.learning_bookings b where b.session_id=s.id and b.learner_id=u),
 'seats',(select count(*) from crow_private.learning_bookings b where b.session_id=s.id and b.status='confirmed'),
 'materials',case when crow_private.learning_teacher(s,u) or exists(select from crow_private.learning_bookings b
 where b.session_id=s.id and b.learner_id=u and b.status='confirmed') then s.materials else '[]'::jsonb end)
 from public.learning_sessions s left join public.creator_profiles c on c.user_id=s.teacher_id
 where (p_id is null or s.id=p_id) and
 (case when p_mine then s.teacher_id=u or exists(select from crow_private.learning_bookings b where b.session_id=s.id and b.learner_id=u)
 else s.status='open' or s.teacher_id=u end)
 order by s.starts_at limit 200;
end $$;
create function public.crow_learning_book(p_id uuid,p_cancel boolean default false) returns text
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); s public.learning_sessions; b text;
begin
 select * into s from public.learning_sessions where id=p_id for update;
 if not found or s.teacher_id=u or s.status<>'open' or s.starts_at<=now() then raise exception 'Booking unavailable' using errcode='42501'; end if;
 if p_cancel then
 update crow_private.learning_bookings set status='cancelled' where session_id=p_id and learner_id=u;
 return 'cancelled'; end if;
 select status into b from crow_private.learning_bookings where session_id=p_id and learner_id=u;
 if b in ('confirmed','test_pending') then raise exception 'Already booked' using errcode='23505'; end if;
 if (select count(*) from crow_private.learning_bookings where session_id=p_id and status='confirmed')>=s.capacity
 then raise exception 'Session is full'; end if;
 b:=case when s.price_inr=0 then 'confirmed' else 'test_pending' end;
 insert into crow_private.learning_bookings values(p_id,u,b,now())
 on conflict(session_id,learner_id) do update set status=excluded.status,created_at=now();
 return b;
end $$;
create function public.crow_learning_cancel(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 update public.learning_sessions set status='cancelled' where id=p_id and teacher_id=u and classroom_state='scheduled';
 if not found then raise exception 'Cancellation denied' using errcode='42501'; end if;
end $$;
create function public.crow_class_access(p_id uuid) returns text
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); s public.learning_sessions; begin
 select * into s from public.learning_sessions where id=p_id;
 if not found then raise exception 'Classroom unavailable' using errcode='42501'; end if;
 return crow_private.class_access(s,u);
end $$;
-- Token broker only. All caller IDs must come from a verified user JWT.
create function public.crow_class_control(p_uid uuid,p_id uuid,p_action text,p_target uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.learning_sessions; role_name text;
begin
 select * into s from public.learning_sessions where id=p_id for update;
 if not found then raise exception 'Classroom unavailable' using errcode='42501'; end if;
 role_name:=crow_private.class_access(s,p_uid);
 if p_action='join' then
 if s.status<>'open' or s.classroom_state='ended' or now()<s.starts_at-interval '15 minutes'
 or now()>s.starts_at+make_interval(mins=>s.duration_minutes+30) then raise exception 'Classroom not open'; end if;
 if role_name='teacher' then update public.learning_sessions set classroom_state='live' where id=p_id; end if;
 if role_name='student' and s.classroom_state<>'live' then raise exception 'Teacher has not started'; end if;
 insert into crow_private.class_members(session_id,user_id) values(p_id,p_uid) on conflict do nothing;
 elsif p_action in ('publish','unpublish','annotate','unannotate','remove','end') then
 if role_name<>'teacher' or s.classroom_state<>'live' then raise exception 'Teacher required' using errcode='42501'; end if;
 if p_action='end' then update public.learning_sessions set classroom_state='ended',status='completed' where id=p_id;
 update crow_private.class_attendance set left_at=greatest(joined_at,now()) where session_id=p_id and left_at is null;
 else
 if p_target is null or p_target=p_uid or not exists(select from crow_private.learning_bookings
 where session_id=p_id and learner_id=p_target and status='confirmed') then raise exception 'Invalid student'; end if;
 insert into crow_private.class_members(session_id,user_id,publishing,annotating,removed) values(p_id,p_target,p_action='publish',p_action='annotate',p_action='remove')
 on conflict(session_id,user_id) do update set publishing=case when p_action in ('publish','unpublish','remove') then excluded.publishing and not crow_private.class_members.removed else crow_private.class_members.publishing end,
 annotating=case when p_action in ('annotate','unannotate','remove') then excluded.annotating and not crow_private.class_members.removed else crow_private.class_members.annotating end,
 removed=crow_private.class_members.removed or excluded.removed;
 end if;
 else raise exception 'Invalid action'; end if;
 return jsonb_build_object('role',role_name,'room','crow-class-'||p_id::text,'publishing',
 role_name='teacher' or coalesce((select publishing and not removed from crow_private.class_members where session_id=p_id and user_id=p_uid),false));
end $$;
create function public.crow_class_workspace(p_id uuid,p_action text default 'read',p_payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); s public.learning_sessions; r text; result jsonb; page_no integer;
begin
 select * into s from public.learning_sessions where id=p_id;
 if not found then raise exception 'Classroom unavailable' using errcode='42501'; end if;
 r:=crow_private.class_access(s,u);
 if p_action='hand' then
 insert into crow_private.class_members(session_id,user_id,hand) values(p_id,u,coalesce((p_payload->>'raised')::boolean,false))
 on conflict(session_id,user_id) do update set hand=excluded.hand;
 elsif p_action='present' then
 if r<>'teacher' then raise exception 'Teacher required' using errcode='42501'; end if;
 insert into crow_private.class_presentation(session_id,document_id,page,zoom)
 values(p_id,(p_payload->>'documentId')::uuid,(p_payload->>'page')::integer,(p_payload->>'zoom')::integer)
 on conflict(session_id) do update set document_id=excluded.document_id,page=excluded.page,zoom=excluded.zoom;
 elsif p_action in ('chat','question') then
 insert into crow_private.class_messages(session_id,user_id,kind,body) values(p_id,u,p_action,trim(p_payload->>'body'));
 elsif p_action='board' then
 if r<>'teacher' and not coalesce((select annotating and not removed from crow_private.class_members where session_id=p_id and user_id=u),false)
 then raise exception 'Annotation permission required' using errcode='42501'; end if;
 if s.classroom_state<>'live' or coalesce(jsonb_typeof(p_payload->'operation'->'points'),'')<>'array'
 or jsonb_array_length(p_payload->'operation'->'points') not between 1 and 350
 or coalesce(p_payload->'operation'->>'color','') !~ '^#[0-9a-fA-F]{6}$'
 or length(coalesce(p_payload->'operation'->>'text',''))>200
 then raise exception 'Invalid drawing'; end if;
 if exists(select from jsonb_array_elements(p_payload->'operation'->'points') pt
 where jsonb_typeof(pt)<>'array' or jsonb_array_length(pt)<>2
 or jsonb_typeof(pt->0)<>'number' or jsonb_typeof(pt->1)<>'number'
 or (pt->>0)::numeric not between 0 and 1000 or (pt->>1)::numeric not between 0 and 600)
 then raise exception 'Invalid drawing coordinates'; end if;
 page_no:=(p_payload->>'page')::integer;
 if p_payload->'operation'->>'type' not in ('stroke','line','arrow','rect','ellipse','text','erase') then raise exception 'Invalid drawing'; end if;
 insert into crow_private.class_board(session_id,author_id,page,operation) values(p_id,u,page_no,p_payload->'operation');
 elsif p_action in ('undo','redo') then
 if s.classroom_state<>'live' or (r<>'teacher' and not coalesce((select annotating and not removed
 from crow_private.class_members where session_id=p_id and user_id=u),false))
 then raise exception 'Annotation permission required' using errcode='42501'; end if;
 update crow_private.class_board set removed=(p_action='undo') where id=(select id from crow_private.class_board
 where session_id=p_id and author_id=u and page=(p_payload->>'page')::integer and removed=(p_action='redo')
 order by created_at desc,id desc limit 1);
 elsif p_action<>'read' then raise exception 'Invalid action'; end if;
 select jsonb_build_object('role',r,'messages',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at) from
 (select id,user_id,kind,body,created_at from crow_private.class_messages where session_id=p_id order by created_at desc limit 100) x),'[]'),
 'board',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at,x.id) from
 (select id,author_id,page,operation,created_at from crow_private.class_board where session_id=p_id and not removed order by created_at desc limit 2000) x),'[]'),
 'documents',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'title',d.title)) from
 crow_private.class_documents cd join public.study_documents d on d.id=cd.document_id where cd.session_id=p_id),'[]'),
 'presentation',(select to_jsonb(p) from crow_private.class_presentation p where p.session_id=p_id),
 'members',coalesce((select jsonb_agg(to_jsonb(m)) from crow_private.class_members m where m.session_id=p_id),'[]'))
 into result;
 return result;
end $$;
create function public.crow_learning_feedback(p_id uuid,p_rating integer,p_body text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 if not exists(select from crow_private.learning_bookings b join public.learning_sessions s on s.id=b.session_id
 where b.session_id=p_id and b.learner_id=u and b.status='confirmed' and s.classroom_state='ended')
 then raise exception 'Feedback unavailable' using errcode='42501'; end if;
 insert into crow_private.learning_feedback values(p_id,u,p_rating,coalesce(p_body,''))
 on conflict(session_id,learner_id) do update set rating=excluded.rating,body=excluded.body;
end $$;
-- Returns a storage path only to the trusted broker after current membership is checked.
create function public.crow_class_document(p_uid uuid,p_id uuid,p_document uuid) returns text
language plpgsql stable security definer set search_path='' as $$
declare s public.learning_sessions; result text; begin
 select * into s from public.learning_sessions where id=p_id;
 if not found then raise exception 'Classroom unavailable'; end if;
 perform crow_private.class_access(s,p_uid);
 select d.object_key into result from crow_private.class_documents c join public.study_documents d on d.id=c.document_id
 where c.session_id=p_id and c.document_id=p_document and d.user_id=s.teacher_id;
 if result is null then raise exception 'Document unavailable' using errcode='42501'; end if;
 return result;
end $$;
revoke all on function public.crow_class_document(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.crow_class_document(uuid,uuid,uuid) to service_role;
-- Only the verified LiveKit webhook can record attendance.
create function public.crow_class_media_allowed(p_id uuid,p_user uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare s public.learning_sessions; r text; begin
 select * into s from public.learning_sessions where id=p_id;
 if not found or s.classroom_state<>'live' then return false; end if;
 r:=crow_private.class_access(s,p_user);
 return r='teacher' or coalesce((select publishing and not removed from crow_private.class_members
 where session_id=p_id and user_id=p_user),false);
end $$;
revoke all on function public.crow_class_media_allowed(uuid,uuid) from public,anon,authenticated;
grant execute on function public.crow_class_media_allowed(uuid,uuid) to service_role;
create function public.crow_class_event(p_event text,p_time bigint,p_id uuid,p_user uuid,p_join boolean)
returns void language plpgsql security definer set search_path='' as $$
declare s public.learning_sessions; begin
 if length(p_event) not between 1 and 120 or p_time<=0 then raise exception 'Invalid event'; end if;
 select * into s from public.learning_sessions where id=p_id for update;
 if not found then raise exception 'Unknown classroom'; end if;
 if exists(select from crow_private.class_events where event_id=p_event or
 (session_id=p_id and subject=p_user::text and event_time>p_time)) then return; end if;
 if p_join then
 perform crow_private.class_access(s,p_user);
 if s.classroom_state<>'live' then raise exception 'Classroom not live'; end if;
 insert into crow_private.class_attendance(session_id,user_id,joined_at)
 values(p_id,p_user,least(to_timestamp(p_time),now())) on conflict(session_id,user_id) where left_at is null do nothing;
 insert into crow_private.class_members(session_id,user_id,joined_at) values(p_id,p_user,now())
 on conflict(session_id,user_id) do update set joined_at=coalesce(crow_private.class_members.joined_at,now()),left_at=null;
 else update crow_private.class_members set left_at=now() where session_id=p_id and user_id=p_user;
 update crow_private.class_attendance set left_at=greatest(joined_at,least(to_timestamp(p_time),now()))
 where session_id=p_id and user_id=p_user and left_at is null; end if;
 insert into crow_private.class_events values(p_event,p_id,p_time,p_user::text);
end $$;
create function public.crow_learning_impact() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin return jsonb_build_object(
 'sessions',(select count(*) from public.learning_sessions where teacher_id=u and classroom_state='ended'),
 'learners',(select count(distinct m.user_id) from crow_private.class_members m join public.learning_sessions s on s.id=m.session_id
 where s.teacher_id=u and m.user_id<>u and m.joined_at is not null),
 'teaching_minutes',(select coalesce(floor(sum(extract(epoch from (coalesce(a.left_at,now())-a.joined_at)))/60),0) from crow_private.class_attendance a join public.learning_sessions s on s.id=a.session_id where s.teacher_id=u and a.user_id=u));
end $$;
revoke all on function public.crow_class_event(text,bigint,uuid,uuid,boolean),public.crow_learning_impact() from public,anon,authenticated;
grant execute on function public.crow_class_event(text,bigint,uuid,uuid,boolean) to service_role;
grant execute on function public.crow_learning_impact() to authenticated;
revoke all on function crow_private.learning_teacher(public.learning_sessions,uuid),crow_private.class_access(public.learning_sessions,uuid) from public,anon,authenticated;
revoke all on function public.crow_learning_create(jsonb),public.crow_learning_list(uuid,boolean),
 public.crow_learning_book(uuid,boolean),public.crow_learning_cancel(uuid),public.crow_class_access(uuid),
 public.crow_class_control(uuid,uuid,text,uuid),public.crow_class_workspace(uuid,text,jsonb),
 public.crow_learning_feedback(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.crow_learning_create(jsonb),public.crow_learning_list(uuid,boolean),
 public.crow_learning_book(uuid,boolean),public.crow_learning_cancel(uuid),public.crow_class_access(uuid),
 public.crow_class_workspace(uuid,text,jsonb),public.crow_learning_feedback(uuid,integer,text) to authenticated;
grant execute on function public.crow_class_control(uuid,uuid,text,uuid) to service_role;
commit;
