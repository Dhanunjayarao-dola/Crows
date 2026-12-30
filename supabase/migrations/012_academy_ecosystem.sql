-- Phase 6. Additive academy ecosystem. Requires 001–011.
begin;
set local lock_timeout='5s';
create table crow_private.academy_courses (
 id uuid primary key default gen_random_uuid(), institute_id uuid not null references public.institutes(id),
 title text not null check(length(title) between 3 and 140), description text not null check(length(description) between 1 and 3000),
 exams text[] not null, subjects text[] not null, language text not null references public.languages(code),
 objectives text not null, difficulty text not null check(difficulty in ('introductory','intermediate','advanced')),
 prerequisites text not null default '', duration_days integer not null check(duration_days between 1 and 3650),
 validity_days integer not null check(validity_days between 1 and 3650), price_inr numeric(10,2) not null check(price_inr>=0),
 status text not null default 'draft' check(status in ('draft','published','archived','unavailable')), preview text not null default '',
 created_at timestamptz not null default now()
);
create index academy_course_tenant on crow_private.academy_courses(institute_id,status);
create table crow_private.academy_modules (
 id uuid primary key default gen_random_uuid(), course_id uuid not null references crow_private.academy_courses(id),
 title text not null, position integer not null check(position>0), unique(course_id,position)
);
create table crow_private.academy_lessons (
 id uuid primary key default gen_random_uuid(), module_id uuid not null references crow_private.academy_modules(id),
 title text not null, position integer not null check(position>0),
 kind text not null check(kind in ('live','video','pdf','notes','assessment','assignment')),
 content jsonb not null default '{}', unique(module_id,position)
);
create table crow_private.academy_batches (
 id uuid primary key default gen_random_uuid(), course_id uuid not null references crow_private.academy_courses(id),
 name text not null, starts_on date not null, ends_on date not null, capacity integer not null check(capacity between 1 and 50),
 check(ends_on>=starts_on)
);
create table crow_private.academy_faculty (
 course_id uuid references crow_private.academy_courses(id), member_id uuid references public.institute_members(id),
 batch_id uuid references crow_private.academy_batches(id), primary key(course_id,member_id)
);
create table crow_private.academy_enrolments (
 batch_id uuid references crow_private.academy_batches(id), student_id uuid references public.profiles(id),
 status text not null check(status in ('confirmed','test_pending','cancelled')), valid_until date not null,
 created_at timestamptz not null default now(), primary key(batch_id,student_id)
);
create table crow_private.academy_classes (
 session_id uuid primary key references public.learning_sessions(id), batch_id uuid not null references crow_private.academy_batches(id)
);
create table crow_private.academy_documents (
 course_id uuid references crow_private.academy_courses(id), document_id uuid references public.study_documents(id),
 primary key(course_id,document_id)
);
create table crow_private.academy_completions (
 lesson_id uuid references crow_private.academy_lessons(id), student_id uuid references public.profiles(id),
 completed_at timestamptz not null default now(), primary key(lesson_id,student_id)
);
create table crow_private.academy_assignments (
 id uuid primary key default gen_random_uuid(), batch_id uuid not null references crow_private.academy_batches(id),
 title text not null, instructions text not null, due_at timestamptz not null
);
create table crow_private.academy_submissions (
 assignment_id uuid references crow_private.academy_assignments(id), student_id uuid references public.profiles(id),
 body text not null check(length(body)<=10000), submitted_at timestamptz not null default now(),
 feedback text, grade numeric check(grade between 0 and 100), primary key(assignment_id,student_id)
);
create table crow_private.academy_submission_documents (
 assignment_id uuid, student_id uuid, document_id uuid references public.study_documents(id),
 primary key(assignment_id,student_id,document_id),
 foreign key(assignment_id,student_id) references crow_private.academy_submissions(assignment_id,student_id)
);
alter table crow_private.academy_submission_documents enable row level security;
revoke all on crow_private.academy_submission_documents from public,anon,authenticated;
create table crow_private.academy_announcements (
 id uuid primary key default gen_random_uuid(), batch_id uuid not null references crow_private.academy_batches(id),
 author_id uuid not null references public.profiles(id), body text not null check(length(body) between 1 and 3000),
 created_at timestamptz not null default now()
);
create table crow_private.academy_follows (
 institute_id uuid references public.institutes(id), user_id uuid references public.profiles(id), primary key(institute_id,user_id)
);
create table crow_private.academy_reviews (
 course_id uuid references crow_private.academy_courses(id), student_id uuid references public.profiles(id),
 rating integer not null check(rating between 1 and 5), body text not null check(length(body)<=1000),
 primary key(course_id,student_id)
);
create table crow_private.academy_reviews_queue (
 id uuid primary key default gen_random_uuid(), institute_id uuid not null references public.institutes(id),
 state text not null check(state in ('pending','approved','rejected','suspended')), reviewer uuid references public.profiles(id),
 note text not null default '', created_at timestamptz not null default now()
);
create table crow_private.academy_audit (
 id uuid primary key default gen_random_uuid(), institute_id uuid not null references public.institutes(id),
 actor_id uuid not null references public.profiles(id), action text not null, created_at timestamptz not null default now()
);
create table crow_private.academy_verification_documents (
 institute_id uuid references public.institutes(id), document_id uuid references public.study_documents(id),
 primary key(institute_id,document_id)
);
create table crow_private.academy_profiles (
 institute_id uuid primary key references public.institutes(id), logo_url text, banner_url text, website text,
 subjects text[] not null default '{}'
);
alter table crow_private.academy_profiles enable row level security;
revoke all on crow_private.academy_profiles from public,anon,authenticated;
alter table crow_private.academy_verification_documents enable row level security;
revoke all on crow_private.academy_verification_documents from public,anon,authenticated;
do $$ declare t text; begin
 foreach t in array array['academy_courses','academy_modules','academy_lessons','academy_batches','academy_faculty',
 'academy_enrolments','academy_classes','academy_documents','academy_completions','academy_assignments','academy_submissions',
 'academy_announcements','academy_follows','academy_reviews','academy_reviews_queue','academy_audit'] loop
 execute 'alter table crow_private.'||t||' enable row level security';
 execute 'revoke all on crow_private.'||t||' from public,anon,authenticated';
 end loop;
end $$;
create function crow_private.academy_admin(i uuid,u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.institute_members m where m.institute_id=i and m.user_id=u
 and m.status='active' and m.member_role='institute_admin')
$$;
create function crow_private.academy_staff(c uuid,u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from crow_private.academy_courses x where x.id=c and
 (crow_private.academy_admin(x.institute_id,u) or exists(
 select from crow_private.academy_faculty f join public.institute_members m on m.id=f.member_id
 where f.course_id=x.id and m.institute_id=x.institute_id and m.user_id=u and m.status='active' and m.member_role='institute_faculty'
 and (cardinality(m.assigned_subjects)=0 or x.subjects <@ m.assigned_subjects)
 and exists(select from public.institutes i where i.id=x.institute_id and i.verification_status='verified'))))
$$;
create function crow_private.academy_enrolled(c uuid,u uuid,b uuid default null) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from crow_private.academy_enrolments e join crow_private.academy_batches x on x.id=e.batch_id
 join crow_private.academy_courses t on t.id=x.course_id where x.course_id=c and (b is null or x.id=b)
 and e.student_id=u and e.status='confirmed' and e.valid_until>=(now() at time zone 'Asia/Kolkata')::date
 and t.status='published' and exists(select from public.institutes i where i.id=t.institute_id and i.verification_status='verified'))
$$;
create function crow_private.academy_batch_staff(b uuid,u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from crow_private.academy_batches x join crow_private.academy_courses c on c.id=x.course_id
 where x.id=b and (crow_private.academy_admin(c.institute_id,u) or exists(
 select from crow_private.academy_faculty f join public.institute_members m on m.id=f.member_id
 where f.course_id=c.id and (f.batch_id is null or f.batch_id=b) and m.institute_id=c.institute_id
 and m.user_id=u and m.status='active' and m.member_role='institute_faculty'
 and (cardinality(m.assigned_subjects)=0 or c.subjects <@ m.assigned_subjects)
 and exists(select from public.institutes i where i.id=c.institute_id and i.verification_status='verified'))))
$$;
create function crow_private.academy_audit_write(i uuid,u uuid,a text) returns void language sql security definer set search_path='' as $$
 insert into crow_private.academy_audit(institute_id,actor_id,action) values(i,u,a)
$$;
create function public.crow_academy_review(i uuid,decision text,note text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 if not exists(select from public.user_roles where user_id=u and role_code='platform_admin')
 or decision not in ('pending','approved','rejected','suspended') then raise exception 'Review denied' using errcode='42501'; end if;
 update public.institutes set verification_status=case decision when 'approved' then 'verified' when 'rejected' then 'rejected' else 'pending' end where id=i;
 if not found then raise exception 'Academy unavailable'; end if;
 insert into crow_private.academy_reviews_queue(institute_id,state,reviewer,note) values(i,decision,u,left(coalesce(note,''),2000));
 perform crow_private.academy_audit_write(i,u,'verification:'||decision);
end $$;
create function public.crow_academy_manage(i uuid,action text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); c uuid; b uuid; m uuid; result uuid; begin
 if not crow_private.academy_admin(i,u) then raise exception 'Academy administration required' using errcode='42501'; end if;
 if action='apply_verification' then
 if exists(select from public.institutes where id=i and verification_status='verified')
 or (select state from crow_private.academy_reviews_queue where institute_id=i order by created_at desc,id desc limit 1)='suspended'
 then raise exception 'Verification application unavailable'; end if;
 if not exists(select from crow_private.academy_verification_documents where institute_id=i) then
 raise exception 'Attach a private verification document first'; end if;
 update public.institutes set verification_status='pending' where id=i;
 insert into crow_private.academy_reviews_queue(institute_id,state,note) values(i,'pending','Application submitted');
 elsif action='profile' then
 if coalesce(p->>'logoUrl','') !~ '^(https://[^[:space:]]+)?$'
 or coalesce(p->>'bannerUrl','') !~ '^(https://[^[:space:]]+)?$'
 or coalesce(p->>'website','') !~ '^(https://[^[:space:]]+)?$' then raise exception 'HTTPS URLs required'; end if;
 insert into crow_private.academy_profiles values(i,nullif(p->>'logoUrl',''),nullif(p->>'bannerUrl',''),
 nullif(p->>'website',''),array(select jsonb_array_elements_text(coalesce(p->'subjects','[]'))))
 on conflict(institute_id) do update set logo_url=excluded.logo_url,banner_url=excluded.banner_url,
 website=excluded.website,subjects=excluded.subjects;
 elsif action='course' then
 if exists(select from jsonb_array_elements_text(p->'exams') x where not exists(select from public.exams where slug=x))
 or exists(select from jsonb_array_elements_text(p->'subjects') x where not exists(select from public.subjects where slug=x))
 then raise exception 'Invalid taxonomy'; end if;
 insert into crow_private.academy_courses(institute_id,title,description,exams,subjects,language,objectives,difficulty,prerequisites,duration_days,validity_days,price_inr,preview)
 values(i,p->>'title',p->>'description',array(select jsonb_array_elements_text(p->'exams')),
 array(select jsonb_array_elements_text(p->'subjects')),p->>'language',p->>'objectives',p->>'difficulty',
 coalesce(p->>'prerequisites',''),(p->>'durationDays')::integer,(p->>'validityDays')::integer,(p->>'priceInr')::numeric,coalesce(p->>'preview','')) returning id into result;
 elsif action in ('status','module','batch','faculty') then
 c:=(p->>'courseId')::uuid;
 if not exists(select from crow_private.academy_courses where id=c and institute_id=i) then raise exception 'Course denied' using errcode='42501'; end if;
 if action='status' then update crow_private.academy_courses set status=p->>'status' where id=c;
 elsif action='module' then insert into crow_private.academy_modules(course_id,title,position)
 values(c,p->>'title',(p->>'position')::integer) returning id into result;
 elsif action='batch' then insert into crow_private.academy_batches(course_id,name,starts_on,ends_on,capacity)
 values(c,p->>'name',(p->>'startsOn')::date,(p->>'endsOn')::date,(p->>'capacity')::integer) returning id into result;
 else
 m:=(p->>'memberId')::uuid; b:=nullif(p->>'batchId','')::uuid;
 if not exists(select from public.institute_members z join crow_private.academy_courses t on t.id=c
 where z.id=m and z.institute_id=i and z.status='active' and z.member_role='institute_faculty'
 and (cardinality(z.assigned_subjects)=0 or t.subjects <@ z.assigned_subjects))
 or (b is not null and not exists(select from crow_private.academy_batches where id=b and course_id=c))
 then raise exception 'Faculty scope denied' using errcode='42501'; end if;
 insert into crow_private.academy_faculty values(c,m,b) on conflict(course_id,member_id) do update set batch_id=excluded.batch_id;
 end if;
 elsif action='lesson' then
 m:=(p->>'moduleId')::uuid;
 if not exists(select from crow_private.academy_modules x join crow_private.academy_courses c on c.id=x.course_id where x.id=m and c.institute_id=i)
 then raise exception 'Module denied' using errcode='42501'; end if;
 if p->>'kind' not in ('notes','assignment','assessment','pdf','video','live') then raise exception 'Invalid lesson kind'; end if;
 c:=(select course_id from crow_private.academy_modules where id=m);
 if p->>'kind'='pdf' and not exists(select from crow_private.academy_documents
 where course_id=c and document_id=nullif(p->>'referenceId','')::uuid) then raise exception 'Course PDF required'; end if;
 if p->>'kind'='video' and not exists(select from public.daily_briefings where id=nullif(p->>'referenceId','')::uuid and status='published')
 then raise exception 'Published recording required'; end if;
 if p->>'kind'='assessment' and not exists(select from crow_private.academy_assessments
 where course_id=c and batch_id is null and assessment_id=nullif(p->>'referenceId','')::uuid)
 then raise exception 'Course assessment required'; end if;
 if p->>'kind'='live' and not exists(select from crow_private.academy_classes ac join crow_private.academy_batches b on b.id=ac.batch_id
 where b.course_id=c and ac.session_id=nullif(p->>'referenceId','')::uuid) then raise exception 'Course classroom required'; end if;
 insert into crow_private.academy_lessons(module_id,title,position,kind,content)
 values(m,p->>'title',(p->>'position')::integer,p->>'kind',jsonb_build_object('text',left(coalesce(p->>'text',''),10000),
 'reference_id',nullif(p->>'referenceId',''))) returning id into result;
 elsif action in ('document','verification_document') then
 m:=(p->>'documentId')::uuid;
 if not exists(select from public.study_documents where id=m and user_id=u) then raise exception 'Document ownership required' using errcode='42501'; end if;
 if action='document' then
 if not exists(select from crow_private.academy_courses where id=(p->>'courseId')::uuid and institute_id=i)
 then raise exception 'Course denied' using errcode='42501'; end if;
 insert into crow_private.academy_documents values((p->>'courseId')::uuid,m) on conflict do nothing;
 else insert into crow_private.academy_verification_documents values(i,m) on conflict do nothing; end if;
 elsif action='revoke_faculty' then
 m:=(p->>'memberId')::uuid;
 update public.institute_members set status='revoked' where id=m and institute_id=i and member_role='institute_faculty';
 if not found then raise exception 'Membership denied' using errcode='42501'; end if;
 else raise exception 'Invalid action'; end if;
 perform crow_private.academy_audit_write(i,u,action);
 return jsonb_build_object('id',result,'ok',true);
end $$;
create function public.crow_academy_enrol(b uuid,cancel boolean default false) returns text
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); x crow_private.academy_batches; c crow_private.academy_courses; st text;
begin
 select * into x from crow_private.academy_batches where id=b for update;
 if not found then raise exception 'Batch unavailable'; end if;
 select * into c from crow_private.academy_courses where id=x.course_id;
 if cancel then update crow_private.academy_enrolments set status='cancelled' where batch_id=b and student_id=u; return 'cancelled'; end if;
 if c.status<>'published' or not exists(select from public.institutes where id=c.institute_id and verification_status='verified')
 or x.ends_on<(now() at time zone 'Asia/Kolkata')::date then raise exception 'Enrolment unavailable'; end if;
 if exists(select from crow_private.academy_enrolments where batch_id=b and student_id=u and status in ('confirmed','test_pending'))
 then raise exception 'Already enrolled' using errcode='23505'; end if;
 if (select count(*) from crow_private.academy_enrolments where batch_id=b and status='confirmed')>=x.capacity then raise exception 'Batch full'; end if;
 st:=case when c.price_inr=0 then 'confirmed' else 'test_pending' end;
 insert into crow_private.academy_enrolments(batch_id,student_id,status,valid_until)
 values(b,u,st,least(x.ends_on,greatest(x.starts_on,(now() at time zone 'Asia/Kolkata')::date)+c.validity_days))
 on conflict(batch_id,student_id) do update set status=excluded.status,valid_until=excluded.valid_until;
 return st;
end $$;
create function public.crow_academy_catalog(i uuid default null,mine boolean default false) returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 return query select to_jsonb(c)||jsonb_build_object('institute_name',n.name,'slug',n.slug,'verified',n.verification_status='verified',
 'batches',coalesce((select jsonb_agg(to_jsonb(b)||jsonb_build_object('enrolment',(select e.status from crow_private.academy_enrolments e where e.batch_id=b.id and e.student_id=u)))
 from crow_private.academy_batches b where b.course_id=c.id),'[]'),
 'modules',coalesce((select jsonb_agg(to_jsonb(m)||jsonb_build_object('lessons',coalesce((select jsonb_agg(
 jsonb_build_object('id',l.id,'title',l.title,'kind',l.kind,'position',l.position,'content',case when crow_private.academy_staff(c.id,u)
 or crow_private.academy_enrolled(c.id,u) then l.content end,'completed',exists(select from crow_private.academy_completions z where z.lesson_id=l.id and z.student_id=u)) order by l.position)
 from crow_private.academy_lessons l where l.module_id=m.id),'[]')) order by m.position)
 from crow_private.academy_modules m where m.course_id=c.id),'[]'),
 'rating',(select avg(r.rating) from crow_private.academy_reviews r where r.course_id=c.id),
 'review_count',(select count(*) from crow_private.academy_reviews r where r.course_id=c.id),
 'documents',case when crow_private.academy_staff(c.id,u) or crow_private.academy_enrolled(c.id,u)
 then coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'title',d.title)) from crow_private.academy_documents ad
 join public.study_documents d on d.id=ad.document_id where ad.course_id=c.id),'[]') else '[]' end,
 'staff',crow_private.academy_staff(c.id,u),'enrolled',crow_private.academy_enrolled(c.id,u))
 from crow_private.academy_courses c join public.institutes n on n.id=c.institute_id
 where (i is null or c.institute_id=i) and
 (case when mine then crow_private.academy_staff(c.id,u) or crow_private.academy_enrolled(c.id,u)
 else (c.status='published' and n.verification_status='verified') or crow_private.academy_staff(c.id,u) end);
end $$;
create function public.crow_academy_work(i uuid,action text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); c uuid:=(p->>'courseId')::uuid; b uuid:=(p->>'batchId')::uuid;
 a uuid:=(p->>'assignmentId')::uuid; l uuid:=(p->>'lessonId')::uuid; result uuid; begin
 if c is not null and not exists(select from crow_private.academy_courses where id=c and institute_id=i) then raise exception 'Course denied' using errcode='42501'; end if;
 if b is not null and not exists(select from crow_private.academy_batches x join crow_private.academy_courses y on y.id=x.course_id where x.id=b and y.institute_id=i) then raise exception 'Batch denied' using errcode='42501'; end if;
 if action='follow' then
 if not exists(select from public.institutes where id=i and verification_status='verified') then raise exception 'Academy unavailable'; end if;
 if coalesce((p->>'follow')::boolean,true) then insert into crow_private.academy_follows values(i,u) on conflict do nothing;
 else delete from crow_private.academy_follows where institute_id=i and user_id=u; end if;
 elsif action='review' then
 if not crow_private.academy_enrolled(c,u) then raise exception 'Enrolment required' using errcode='42501'; end if;
 insert into crow_private.academy_reviews values(c,u,(p->>'rating')::integer,coalesce(p->>'body',''))
 on conflict(course_id,student_id) do update set rating=excluded.rating,body=excluded.body;
 elsif action='complete' then
 if not exists(select from crow_private.academy_lessons z join crow_private.academy_modules m on m.id=z.module_id
 join crow_private.academy_courses x on x.id=m.course_id where z.id=l and x.institute_id=i and crow_private.academy_enrolled(x.id,u))
 then raise exception 'Lesson denied' using errcode='42501'; end if;
 insert into crow_private.academy_completions(lesson_id,student_id) values(l,u) on conflict do nothing;
 elsif action='submit' then
 if not exists(select from crow_private.academy_assignments z join crow_private.academy_batches x on x.id=z.batch_id
 where z.id=a and z.batch_id=b and z.due_at>=now() and crow_private.academy_enrolled(x.course_id,u,b))
 then raise exception 'Submission denied' using errcode='42501'; end if;
 insert into crow_private.academy_submissions(assignment_id,student_id,body) values(a,u,coalesce(p->>'body',''))
 on conflict(assignment_id,student_id) do update set body=excluded.body,submitted_at=now() where crow_private.academy_submissions.grade is null;
 if nullif(p->>'documentId','') is not null then
 if not exists(select from public.study_documents where id=(p->>'documentId')::uuid and user_id=u)
 or not exists(select from crow_private.academy_submissions where assignment_id=a and student_id=u and grade is null)
 then raise exception 'Submission document denied' using errcode='42501'; end if;
 insert into crow_private.academy_submission_documents values(a,u,(p->>'documentId')::uuid) on conflict do nothing;
 end if;
 elsif action in ('assignment','announce','grade') then
 select x.course_id into c from crow_private.academy_batches x where x.id=b;
 if c is null or not crow_private.academy_batch_staff(b,u) then raise exception 'Staff access required' using errcode='42501'; end if;
 if action='assignment' then insert into crow_private.academy_assignments(batch_id,title,instructions,due_at)
 values(b,p->>'title',p->>'instructions',(p->>'dueAt')::timestamptz) returning id into result;
 elsif action='announce' then insert into crow_private.academy_announcements(batch_id,author_id,body) values(b,u,p->>'body');
 else update crow_private.academy_submissions s set feedback=p->>'feedback',grade=(p->>'grade')::numeric
 from crow_private.academy_assignments z where s.assignment_id=z.id and z.id=a and z.batch_id=b and s.student_id=(p->>'studentId')::uuid;
 if not found then raise exception 'Submission denied' using errcode='42501'; end if; end if;
 perform crow_private.academy_audit_write(i,u,action);
 else raise exception 'Invalid action'; end if;
 return jsonb_build_object('ok',true,'id',result);
end $$;
-- Reuse the existing classroom broker and its membership checks for academy classes.
create or replace function crow_private.learning_teacher(s public.learning_sessions,uid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select uid is not null and s.teacher_id=uid and case when s.institute_id is null then
 exists(select from public.user_roles where user_id=uid and role_code='individual_creator')
 else exists(select from crow_private.academy_classes ac join crow_private.academy_batches b on b.id=ac.batch_id
 join crow_private.academy_courses c on c.id=b.course_id join crow_private.academy_faculty f on f.course_id=c.id
 join public.institute_members m on m.id=f.member_id where ac.session_id=s.id and c.institute_id=s.institute_id
 and m.id=s.membership_id and m.user_id=uid and m.institute_id=c.institute_id and m.status='active'
 and (cardinality(m.assigned_subjects)=0 or c.subjects <@ m.assigned_subjects)
 and m.member_role='institute_faculty' and (f.batch_id is null or f.batch_id=b.id)
 and exists(select from public.institutes i where i.id=c.institute_id and i.verification_status='verified')) end
$$;
create or replace function crow_private.class_access(s public.learning_sessions,uid uuid) returns text
language plpgsql stable security definer set search_path='' as $$
begin
 perform crow_private.live_actor(uid);
 if crow_private.learning_teacher(s,uid) then return 'teacher'; end if;
 if exists(select from crow_private.class_members m where m.session_id=s.id and m.user_id=uid and m.removed)
 then raise exception 'Classroom access denied' using errcode='42501'; end if;
 if s.institute_id is not null then
 if s.status='open' and s.classroom_state<>'ended' and exists(
 select from crow_private.academy_classes ac join crow_private.academy_batches b on b.id=ac.batch_id
 where ac.session_id=s.id and crow_private.academy_enrolled(b.course_id,uid,b.id)) then return 'student'; end if;
 else
 if exists(select from crow_private.learning_bookings b where b.session_id=s.id and b.learner_id=uid and b.status='confirmed')
 and s.status='open' and s.classroom_state<>'ended' then return 'student'; end if;
 end if;
 raise exception 'Classroom access denied' using errcode='42501';
end $$;
create function public.crow_academy_schedule(b uuid,m uuid,p jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); c crow_private.academy_courses; teacher uuid; result uuid;
begin
 select x.* into c from crow_private.academy_courses x join crow_private.academy_batches y on y.course_id=x.id where y.id=b;
 if not found or not crow_private.academy_admin(c.institute_id,u) then raise exception 'Scheduling denied' using errcode='42501'; end if;
 select z.user_id into teacher from public.institute_members z join crow_private.academy_faculty f on f.member_id=z.id
 where z.id=m and z.institute_id=c.institute_id and z.status='active' and z.member_role='institute_faculty'
 and (cardinality(z.assigned_subjects)=0 or c.subjects <@ z.assigned_subjects)
 and f.course_id=c.id and (f.batch_id is null or f.batch_id=b);
 if teacher is null or c.status<>'published' or (p->>'exam') is null or not (p->>'exam'=any(c.exams))
 or not (p->>'subject'=any(c.subjects)) or (p->>'startsAt')::timestamptz<=now()
 then raise exception 'Invalid class assignment' using errcode='42501'; end if;
 insert into public.learning_sessions(teacher_id,institute_id,membership_id,title,description,exam,subject,topic,language,
 objectives,difficulty,format,starts_at,duration_minutes,price_inr,capacity)
 select teacher,c.institute_id,m,p->>'title',coalesce(p->>'description','Academy class'),p->>'exam',p->>'subject',
 p->>'topic',c.language,c.objectives,c.difficulty,'group',(p->>'startsAt')::timestamptz,
 (p->>'durationMinutes')::integer,0,x.capacity from crow_private.academy_batches x where x.id=b returning id into result;
 insert into crow_private.academy_classes values(result,b);
 perform crow_private.academy_audit_write(c.institute_id,u,'schedule_class');
 return result;
end $$;
-- Academy classes never enter the individual marketplace or its booking flow.
create or replace function public.crow_learning_list(p_id uuid default null,p_mine boolean default false)
returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 return query select (to_jsonb(s)-'materials')||jsonb_build_object('handle',c.display_handle,
 'booking',(select b.status from crow_private.learning_bookings b where b.session_id=s.id and b.learner_id=u),
 'seats',(select count(*) from crow_private.learning_bookings b where b.session_id=s.id and b.status='confirmed'),
 'materials',case when crow_private.learning_teacher(s,u) or exists(select from crow_private.learning_bookings b
 where b.session_id=s.id and b.learner_id=u and b.status='confirmed') then s.materials else '[]'::jsonb end)
 from public.learning_sessions s left join public.creator_profiles c on c.user_id=s.teacher_id
 where (p_id is null or s.id=p_id) and
 (case when s.institute_id is not null then p_id is not null and
 (crow_private.learning_teacher(s,u) or exists(select from crow_private.academy_classes ac join crow_private.academy_batches b on b.id=ac.batch_id
 where ac.session_id=s.id and crow_private.academy_enrolled(b.course_id,u,b.id)))
 when p_mine then s.teacher_id=u or exists(select from crow_private.learning_bookings b where b.session_id=s.id and b.learner_id=u)
 else s.status='open' or s.teacher_id=u end)
 order by s.starts_at limit 200;
end $$;
create or replace function public.crow_learning_book(p_id uuid,p_cancel boolean default false) returns text
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); s public.learning_sessions; b text; begin
 select * into s from public.learning_sessions where id=p_id for update;
 if not found or s.institute_id is not null or s.teacher_id=u or s.status<>'open' or s.starts_at<=now()
 then raise exception 'Booking unavailable' using errcode='42501'; end if;
 if p_cancel then update crow_private.learning_bookings set status='cancelled' where session_id=p_id and learner_id=u; return 'cancelled'; end if;
 select status into b from crow_private.learning_bookings where session_id=p_id and learner_id=u;
 if b in ('confirmed','test_pending') then raise exception 'Already booked' using errcode='23505'; end if;
 if (select count(*) from crow_private.learning_bookings where session_id=p_id and status='confirmed')>=s.capacity then raise exception 'Session full'; end if;
 b:=case when s.price_inr=0 then 'confirmed' else 'test_pending' end;
 insert into crow_private.learning_bookings values(p_id,u,b,now()) on conflict(session_id,learner_id)
 do update set status=excluded.status,created_at=now(); return b;
end $$;
create or replace function public.crow_learning_cancel(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 update public.learning_sessions set status='cancelled' where id=p_id and teacher_id=u and institute_id is null and classroom_state='scheduled';
 if not found then raise exception 'Cancellation denied' using errcode='42501'; end if;
end $$;
revoke all on function public.crow_academy_schedule(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.crow_academy_schedule(uuid,uuid,jsonb) to authenticated;
revoke all on function crow_private.academy_admin(uuid,uuid),crow_private.academy_staff(uuid,uuid),
 crow_private.academy_enrolled(uuid,uuid,uuid),crow_private.academy_audit_write(uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.crow_academy_review(uuid,text,text),public.crow_academy_manage(uuid,text,jsonb),
 public.crow_academy_enrol(uuid,boolean),public.crow_academy_catalog(uuid,boolean),public.crow_academy_work(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.crow_academy_review(uuid,text,text),public.crow_academy_manage(uuid,text,jsonb),
 public.crow_academy_enrol(uuid,boolean),public.crow_academy_catalog(uuid,boolean),public.crow_academy_work(uuid,text,jsonb) to authenticated;
create table crow_private.academy_assessments (assessment_id uuid primary key references crow_private.assessments(id), course_id uuid not null references crow_private.academy_courses(id), batch_id uuid references crow_private.academy_batches(id));
alter table crow_private.academy_assessments enable row level security; revoke all on crow_private.academy_assessments from public,anon,authenticated;
create or replace function public.crow_question_create(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); result uuid; k text:=p->>'kind'; opts jsonb:=coalesce(p->'options','[]');
begin
 if not exists(select from public.user_roles where user_id=u and role_code='individual_creator') and not exists(select from public.institute_members where user_id=u and status='active') then raise exception 'Author access required' using errcode='42501'; end if;
 if k in ('single','multiple') then
 if jsonb_typeof(opts)<>'array' or jsonb_array_length(opts) not between 2 and 12
 or exists(select from jsonb_array_elements(opts) o where jsonb_typeof(o)<>'string' or length(o#>>'{}') not between 1 and 1000)
 or jsonb_typeof(p->'answer')<>'array' or jsonb_array_length(p->'answer')<1
 or (k='single' and jsonb_array_length(p->'answer')<>1)
 or exists(select from jsonb_array_elements(p->'answer') a where jsonb_typeof(a)<>'number')
 or (select count(*)<>count(distinct a) from jsonb_array_elements(p->'answer') a)
 or exists(select from jsonb_array_elements_text(p->'answer') x where x !~ '^[0-9]{1,2}$' or x::integer>=jsonb_array_length(opts))
 then raise exception 'Invalid answer options'; end if;
 elsif k='numeric' then
 if jsonb_typeof(p->'answer')<>'number' then raise exception 'Numeric answer required'; end if;
 else raise exception 'Invalid question kind'; end if;
 if p->>'sourceType'='verified_pyq' then raise exception 'Official PYQs require independent source verification'; end if;
 insert into crow_private.assessment_questions(owner_id,exam,subject,topic,language,difficulty,source_type,source_reference,
 kind,prompt,options,answer,explanation)
 values(u,p->>'exam',p->>'subject',p->>'topic',p->>'language',p->>'difficulty',coalesce(p->>'sourceType','original'),
 coalesce(p->>'sourceReference',''),k,p->>'prompt',opts,p->'answer',p->>'explanation') returning id into result;
 return result;
end $$;
create function crow_private.academy_course_staff(c uuid,u uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from crow_private.academy_courses x where x.id=c and
 (crow_private.academy_admin(x.institute_id,u) or exists(select from crow_private.academy_faculty f
 join public.institute_members m on m.id=f.member_id join public.institutes i on i.id=m.institute_id
 where f.course_id=c and f.batch_id is null and m.institute_id=x.institute_id and m.user_id=u
 and (cardinality(m.assigned_subjects)=0 or x.subjects <@ m.assigned_subjects)
 and m.status='active' and m.member_role='institute_faculty' and i.verification_status='verified')))
$$;
revoke all on function crow_private.academy_course_staff(uuid,uuid) from public,anon,authenticated;
create function public.crow_academy_assessment_create(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); result uuid; item jsonb; n integer:=0; q uuid;
begin
 if not crow_private.academy_staff((p->>'courseId')::uuid,u) then raise exception 'Course staff required' using errcode='42501'; end if;
 if nullif(p->>'batchId','') is not null and not exists(select from crow_private.academy_batches where id=(p->>'batchId')::uuid and course_id=(p->>'courseId')::uuid) then raise exception 'Batch denied' using errcode='42501'; end if;
 if nullif(p->>'batchId','') is not null and not crow_private.academy_batch_staff((p->>'batchId')::uuid,u) then
 raise exception 'Batch assignment required' using errcode='42501'; end if;
 if nullif(p->>'batchId','') is null and not exists(select from crow_private.academy_courses c where c.id=(p->>'courseId')::uuid and
 (crow_private.academy_admin(c.institute_id,u) or exists(select from crow_private.academy_faculty f join public.institute_members m
 on m.id=f.member_id where f.course_id=c.id and f.batch_id is null and m.user_id=u and m.institute_id=c.institute_id
 and m.status='active' and m.member_role='institute_faculty'))) then raise exception 'Course-wide assignment required' using errcode='42501'; end if;
 if nullif(p->>'sessionId','') is not null and not exists(
 select from crow_private.academy_classes ac join crow_private.academy_batches b on b.id=ac.batch_id
 where ac.session_id=(p->>'sessionId')::uuid and b.course_id=(p->>'courseId')::uuid
 and b.id=nullif(p->>'batchId','')::uuid and crow_private.academy_batch_staff(b.id,u))
 then raise exception 'Classroom scope denied' using errcode='42501'; end if;
 if jsonb_typeof(p->'items')<>'array' or jsonb_array_length(p->'items') not between 1 and 500 then raise exception 'Questions required'; end if;
 insert into crow_private.assessments(owner_id,title,description,exam,subject,kind,duration_minutes,marks,negative_marks,
 attempt_limit,opens_at,closes_at,ranked,status,session_id,section_rules,random_order)
 values(u,p->>'title',coalesce(p->>'description',''),p->>'exam',p->>'subject',p->>'kind',
 (p->>'durationMinutes')::integer,(p->>'marks')::numeric,(p->>'negativeMarks')::numeric,
 (p->>'attemptLimit')::integer,nullif(p->>'opensAt','')::timestamptz,nullif(p->>'closesAt','')::timestamptz,
 coalesce((p->>'ranked')::boolean,false),'draft',nullif(p->>'sessionId','')::uuid,coalesce(p->'sectionRules','{}'),coalesce((p->>'randomOrder')::boolean,false)) returning id into result;
 if exists(select from jsonb_each(coalesce(p->'sectionRules','{}')) e where jsonb_typeof(e.value)<>'object'
 or coalesce(e.value->>'marks','') !~ '^[0-9]{1,5}(\.[0-9]{1,2})?$'
 or coalesce(e.value->>'negativeMarks','') !~ '^[0-9]{1,5}(\.[0-9]{1,2})?$'
 or (e.value->>'marks')::numeric<=0) then raise exception 'Invalid section rules'; end if;
 if p->>'sessionId' is not null and not exists(select from public.learning_sessions where id=(p->>'sessionId')::uuid
 and crow_private.learning_teacher(learning_sessions,u)) then raise exception 'Classroom ownership required' using errcode='42501'; end if;
 for item in select * from jsonb_array_elements(p->'items') loop
 q:=(item->>'id')::uuid;
 if not exists(select from crow_private.assessment_questions where id=q and owner_id=u) then raise exception 'Question ownership required' using errcode='42501'; end if;
 n:=n+1;insert into crow_private.assessment_items values(result,q,n,coalesce(item->>'section',''));
 end loop;
 insert into crow_private.academy_assessments values(result,(p->>'courseId')::uuid,nullif(p->>'batchId','')::uuid);
 return result;
end $$;
create or replace function public.crow_assessment_publish(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 if exists(select from crow_private.academy_assessments x where x.assessment_id=p_id) then
 if not exists(select from crow_private.academy_assessments x where x.assessment_id=p_id and
 (case when x.batch_id is not null then crow_private.academy_batch_staff(x.batch_id,u)
 else crow_private.academy_course_staff(x.course_id,u) end))
 then raise exception 'Publish denied' using errcode='42501'; end if;
 elsif not exists(select from public.user_roles where user_id=u and role_code='individual_creator') then raise exception 'Publish denied' using errcode='42501'; end if;
 update crow_private.assessments set status='published' where id=p_id and owner_id=u and status='draft';
 if not found then raise exception 'Publish denied' using errcode='42501'; end if;
end $$;
create or replace function public.crow_assessment_list() returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 return query select to_jsonb(a)||jsonb_build_object('question_count',(select count(*) from crow_private.assessment_items i where i.assessment_id=a.id))
 from crow_private.assessments a where
 (not exists(select from crow_private.academy_assessments x where x.assessment_id=a.id) and
 (a.owner_id=u or (a.status='published' and (a.session_id is null or exists(
 select from public.learning_sessions s where s.id=a.session_id and (crow_private.learning_teacher(s,u)
 or exists(select from crow_private.learning_bookings b where b.session_id=s.id and b.learner_id=u and b.status='confirmed')))))))
 or exists(select from crow_private.academy_assessments x where x.assessment_id=a.id and
 ((case when x.batch_id is not null then crow_private.academy_batch_staff(x.batch_id,u)
 else crow_private.academy_course_staff(x.course_id,u) end) or (a.status='published' and crow_private.academy_enrolled(x.course_id,u,x.batch_id))))
 order by a.created_at desc limit 200;
end $$;
create or replace function public.crow_attempt_start(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); t crow_private.assessments; a crow_private.assessment_attempts; result uuid;
begin
 select * into t from crow_private.assessments where id=p_id for update;
 if not found or t.status<>'published' or (t.opens_at is not null and now()<t.opens_at)
 or (t.closes_at is not null and now()>=t.closes_at) then raise exception 'Assessment unavailable' using errcode='42501'; end if;
 if exists(select from crow_private.academy_assessments x where x.assessment_id=p_id and not crow_private.academy_enrolled(x.course_id,u,x.batch_id)) then raise exception 'Course access denied' using errcode='42501'; end if;
 if t.session_id is not null then
 if crow_private.class_access((select s from public.learning_sessions s where s.id=t.session_id),u) is null then
 raise exception 'Class access required' using errcode='42501'; end if; end if;
 select * into a from crow_private.assessment_attempts where assessment_id=p_id and learner_id=u and submitted_at is null;
 if found then
 if now()<a.expires_at then return a.id; end if;
 perform crow_private.score_attempt(a.id);
 end if;
 if (select count(*) from crow_private.assessment_attempts where assessment_id=p_id and learner_id=u)>=t.attempt_limit
 then raise exception 'Attempt limit reached'; end if;
 insert into crow_private.assessment_attempts(assessment_id,learner_id,expires_at,question_order)
 values(p_id,u,least(now()+make_interval(mins=>t.duration_minutes),coalesce(t.closes_at,'infinity'::timestamptz)),
 (select array_agg(i.question_id order by case when t.random_order then random() else i.position::double precision end) from crow_private.assessment_items i where i.assessment_id=p_id)) returning id into result;
 return result;
end $$;
create or replace function public.crow_attempt(p_id uuid,p_action text default 'read',p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); a crow_private.assessment_attempts; v_question crow_private.assessment_questions; response jsonb;
begin
 select * into a from crow_private.assessment_attempts where id=p_id and learner_id=u for update;
 if not found then raise exception 'Attempt unavailable' using errcode='42501'; end if;
 if exists(select from crow_private.academy_assessments x where x.assessment_id=a.assessment_id and not crow_private.academy_enrolled(x.course_id,u,x.batch_id)) then raise exception 'Course access denied' using errcode='42501'; end if;
 if a.submitted_at is null and now()>=a.expires_at then perform crow_private.score_attempt(p_id);
 elsif a.submitted_at is null and p_action='submit' then perform crow_private.score_attempt(p_id);
 elsif a.submitted_at is null and p_action='answer' then
 select x.* into v_question from crow_private.assessment_questions x join crow_private.assessment_items i on i.question_id=x.id
 where i.assessment_id=a.assessment_id and x.id=(p_payload->>'questionId')::uuid;
 if not found then raise exception 'Invalid question' using errcode='42501'; end if;
 response:=p_payload->'response';
 if response is not null and response<>'null'::jsonb then
 if v_question.kind='numeric' and jsonb_typeof(response)<>'number' then raise exception 'Invalid numeric response'; end if;
 if v_question.kind<>'numeric' then
 if jsonb_typeof(response)<>'array' then raise exception 'Invalid response'; end if;
 if (v_question.kind='single' and jsonb_array_length(response)>1) or exists(select from jsonb_array_elements_text(response) v
 where v !~ '^[0-9]{1,2}$' or v::integer>=jsonb_array_length(v_question.options))
 or (select count(*)<>count(distinct v) from jsonb_array_elements_text(response) v) then raise exception 'Invalid response'; end if;
 end if; end if;
 insert into crow_private.assessment_answers values(p_id,v_question.id,response,coalesce((p_payload->>'review')::boolean,false))
 on conflict(attempt_id,question_id) do update set response=excluded.response,review=excluded.review;
 elsif p_action<>'read' and p_action not in ('answer','submit') then raise exception 'Invalid action'; end if;
 select * into a from crow_private.assessment_attempts where id=p_id;
 return jsonb_build_object('id',a.id,'assessment_id',a.assessment_id,'server_now',now(),'expires_at',a.expires_at,
 'submitted_at',a.submitted_at,'result',a.result,'questions',case when a.submitted_at is not null then '[]'::jsonb else
 (select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'position',array_position(a.question_order,q.id),'section',i.section_name,'kind',q.kind,
 'prompt',q.prompt,'options',q.options,'response',ans.response,'review',coalesce(ans.review,false)) order by array_position(a.question_order,q.id)),'[]')
 from crow_private.assessment_items i join crow_private.assessment_questions q on q.id=i.question_id
 left join crow_private.assessment_answers ans on ans.attempt_id=p_id and ans.question_id=q.id where i.assessment_id=a.assessment_id) end);
end $$;
revoke all on function public.crow_academy_assessment_create(jsonb) from public,anon,authenticated; grant execute on function public.crow_academy_assessment_create(jsonb) to authenticated;
create function public.crow_academy_workspace(i uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); result jsonb; begin
 if not exists(select from public.institutes where id=i) then raise exception 'Academy unavailable'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'course_id',c.id,'course_title',c.title,'name',b.name,
 'starts_on',b.starts_on,'ends_on',b.ends_on,'staff',crow_private.academy_batch_staff(b.id,u),
 'students',case when crow_private.academy_batch_staff(b.id,u) then coalesce((select jsonb_agg(jsonb_build_object(
 'id',e.student_id,'status',e.status)) from crow_private.academy_enrolments e where e.batch_id=b.id),'[]') end,
 'classes',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'starts_at',s.starts_at,'status',s.status))
 from crow_private.academy_classes ac join public.learning_sessions s on s.id=ac.session_id where ac.batch_id=b.id),'[]'),
 'assignments',coalesce((select jsonb_agg(to_jsonb(a)||jsonb_build_object('submissions',coalesce((
 select jsonb_agg(to_jsonb(z)||jsonb_build_object('documents',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'title',d.title))
 from crow_private.academy_submission_documents ad join public.study_documents d on d.id=ad.document_id
 where ad.assignment_id=z.assignment_id and ad.student_id=z.student_id),'[]'))) from crow_private.academy_submissions z where z.assignment_id=a.id
 and (z.student_id=u or crow_private.academy_batch_staff(b.id,u))),'[]'))) from crow_private.academy_assignments a where a.batch_id=b.id),'[]'),
 'announcements',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc)
 from crow_private.academy_announcements a where a.batch_id=b.id),'[]'),
 'attendance',coalesce((select jsonb_agg(jsonb_build_object('session_id',a.session_id,'user_id',a.user_id,
 'joined_at',a.joined_at,'left_at',a.left_at)) from crow_private.class_attendance a
 join crow_private.academy_classes ac on ac.session_id=a.session_id where ac.batch_id=b.id
 and (a.user_id=u or crow_private.academy_batch_staff(b.id,u))),'[]'),
 'results',case when crow_private.academy_batch_staff(b.id,u) then coalesce((
 select jsonb_agg(jsonb_build_object('student_id',a.learner_id,'assessment_id',x.assessment_id,'title',t.title,
 'score',a.result->'score','accuracy',a.result->'accuracy','submitted_at',a.submitted_at))
 from crow_private.academy_assessments x join crow_private.assessment_attempts a on a.assessment_id=x.assessment_id
 join crow_private.assessments t on t.id=x.assessment_id
 where x.course_id=c.id and (x.batch_id=b.id or (x.batch_id is null and exists(
 select from crow_private.academy_enrolments e where e.batch_id=b.id and e.student_id=a.learner_id)))
 and a.submitted_at is not null),'[]') else '[]' end))
 ,'[]') into result from crow_private.academy_batches b join crow_private.academy_courses c on c.id=b.course_id
 where c.institute_id=i and (crow_private.academy_batch_staff(b.id,u) or crow_private.academy_enrolled(c.id,u,b.id));
 return result;
end $$;
-- Paths are returned only to the trusted signing function, after current authorization.
create function public.crow_academy_document(p_uid uuid,p_id uuid,p_document uuid,p_verification boolean)
returns text language plpgsql stable security definer set search_path='' as $$
declare path text; begin
 perform crow_private.live_actor(p_uid);
 if p_verification then
 if not crow_private.academy_admin(p_id,p_uid) and not exists(
 select from public.user_roles where user_id=p_uid and role_code='platform_admin') then
 raise exception 'Verification access denied' using errcode='42501'; end if;
 select d.object_key into path from crow_private.academy_verification_documents v join public.study_documents d on d.id=v.document_id
 where v.institute_id=p_id and v.document_id=p_document;
 else
 if not crow_private.academy_staff(p_id,p_uid) and not crow_private.academy_enrolled(p_id,p_uid) then
 raise exception 'Course access denied' using errcode='42501'; end if;
 select d.object_key into path from crow_private.academy_documents v join public.study_documents d on d.id=v.document_id
 where v.course_id=p_id and v.document_id=p_document;
 end if;
 if path is null then raise exception 'Document unavailable' using errcode='42501'; end if;
 return path;
end $$;
revoke all on function crow_private.academy_batch_staff(uuid,uuid),public.crow_academy_workspace(uuid),
 public.crow_academy_document(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.crow_academy_workspace(uuid) to authenticated;
grant execute on function public.crow_academy_document(uuid,uuid,uuid,boolean) to service_role;
create or replace function public.crow_question_list() returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 return query select to_jsonb(q) from crow_private.assessment_questions q where owner_id=u order by created_at desc limit 500;
end $$;
create function public.crow_academy_storefront(i uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); result jsonb; begin
 select jsonb_build_object('id',n.id,'name',n.name,'slug',n.slug,'description',n.description,
 'verification_status',n.verification_status,'logo_url',p.logo_url,'banner_url',p.banner_url,'website',p.website,
 'subjects',coalesce(p.subjects,'{}'),'exams',n.exam_categories,'languages',n.teaching_languages,
 'faculty',coalesce((select jsonb_agg(distinct jsonb_build_object('handle',cp.display_handle,'course_id',c.id))
 from crow_private.academy_faculty f join crow_private.academy_courses c on c.id=f.course_id
 join public.institute_members m on m.id=f.member_id left join public.creator_profiles cp on cp.user_id=m.user_id
 where c.institute_id=i and c.status='published' and m.status='active' and m.member_role='institute_faculty'),'[]'),
 'following',exists(select from crow_private.academy_follows f where f.institute_id=i and f.user_id=u),
 'can_manage',crow_private.academy_admin(i,u),'workspace',exists(select from public.institute_members m where m.institute_id=i and m.user_id=u and m.status='active'),
 'owner',n.created_by=u,'reviewer',exists(select from public.user_roles where user_id=u and role_code='platform_admin'))
 into result from public.institutes n left join crow_private.academy_profiles p on p.institute_id=n.id
 where n.id=i and (n.verification_status='verified' or exists(select from public.institute_members m
 where m.institute_id=i and m.user_id=u and m.status='active') or exists(select from public.user_roles where user_id=u and role_code='platform_admin'));
 if result is null then raise exception 'Academy unavailable' using errcode='42501'; end if;
 return result;
end $$;
revoke all on function public.crow_academy_storefront(uuid) from public,anon,authenticated;
grant execute on function public.crow_academy_storefront(uuid) to authenticated;
create function public.crow_academy_calendar(day date) returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 return query select jsonb_build_object('id',s.id,'title',s.title,'starts_at',s.starts_at,'institute_id',s.institute_id)
 from crow_private.academy_classes ac join public.learning_sessions s on s.id=ac.session_id
 join crow_private.academy_batches b on b.id=ac.batch_id
 where (s.starts_at at time zone 'Asia/Kolkata')::date=day and
 (crow_private.learning_teacher(s,u) or crow_private.academy_enrolled(b.course_id,u,b.id));
end $$;
revoke all on function public.crow_academy_calendar(date) from public,anon,authenticated;
grant execute on function public.crow_academy_calendar(date) to authenticated;
create function public.crow_academy_analytics(i uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 if not crow_private.academy_admin(i,u) then raise exception 'Administrator required' using errcode='42501'; end if;
 return jsonb_build_object(
 'courses',(select count(*) from crow_private.academy_courses where institute_id=i and status='published'),
 'batches',(select count(*) from crow_private.academy_batches b join crow_private.academy_courses c on c.id=b.course_id where c.institute_id=i),
 'students',(select count(distinct e.student_id) from crow_private.academy_enrolments e join crow_private.academy_batches b on b.id=e.batch_id
 join crow_private.academy_courses c on c.id=b.course_id where c.institute_id=i and e.status='confirmed'),
 'attendance',(select count(*) from crow_private.class_attendance a join crow_private.academy_classes ac on ac.session_id=a.session_id
 join crow_private.academy_batches b on b.id=ac.batch_id join crow_private.academy_courses c on c.id=b.course_id where c.institute_id=i),
 'completions',(select count(*) from crow_private.academy_completions z join crow_private.academy_lessons l on l.id=z.lesson_id
 join crow_private.academy_modules m on m.id=l.module_id join crow_private.academy_courses c on c.id=m.course_id where c.institute_id=i),
 'submissions',(select count(*) from crow_private.academy_submissions s join crow_private.academy_assignments a on a.id=s.assignment_id
 join crow_private.academy_batches b on b.id=a.batch_id join crow_private.academy_courses c on c.id=b.course_id where c.institute_id=i),
 'assessment_attempts',(select count(*) from crow_private.assessment_attempts a join crow_private.academy_assessments x on x.assessment_id=a.assessment_id
 join crow_private.academy_courses c on c.id=x.course_id where c.institute_id=i and a.submitted_at is not null),
 'classes',(select count(*) from crow_private.academy_classes ac join crow_private.academy_batches b on b.id=ac.batch_id
 join crow_private.academy_courses c on c.id=b.course_id where c.institute_id=i),
 'faculty_teaching',(select coalesce(jsonb_agg(to_jsonb(g)),'[]') from (
 select s.teacher_id,count(*) classes from crow_private.academy_classes ac join public.learning_sessions s on s.id=ac.session_id
 join crow_private.academy_batches b on b.id=ac.batch_id join crow_private.academy_courses c on c.id=b.course_id
 where c.institute_id=i group by s.teacher_id) g),
 'subject_topic_performance',coalesce((select jsonb_agg(to_jsonb(g)) from (
 select d->>'subject' subject,d->>'topic' topic,sum((d->>'total')::integer) total,sum((d->>'correct')::integer) correct
 from crow_private.assessment_attempts a join crow_private.academy_assessments x on x.assessment_id=a.assessment_id
 join crow_private.academy_courses c on c.id=x.course_id
 cross join lateral jsonb_array_elements(a.result->'performance') d
 where c.institute_id=i and a.submitted_at is not null group by 1,2) g),'[]'));
end $$;
revoke all on function public.crow_academy_analytics(uuid) from public,anon,authenticated;
grant execute on function public.crow_academy_analytics(uuid) to authenticated;
create function public.crow_academy_review_queue() returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 if not exists(select from public.user_roles where user_id=u and role_code='platform_admin')
 then raise exception 'Reviewer required' using errcode='42501'; end if;
 return query select jsonb_build_object('id',i.id,'name',i.name,'status',i.verification_status,
 'documents',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'title',d.title))
 from crow_private.academy_verification_documents v join public.study_documents d on d.id=v.document_id
 where v.institute_id=i.id),'[]'),
 'history',coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc)
 from crow_private.academy_reviews_queue r where r.institute_id=i.id),'[]'))
 from public.institutes i;
end $$;
revoke all on function public.crow_academy_review_queue() from public,anon,authenticated;
grant execute on function public.crow_academy_review_queue() to authenticated;
create function public.crow_academy_submission_document(p_uid uuid,p_assignment uuid,p_student uuid,p_document uuid)
returns text language plpgsql stable security definer set search_path='' as $$
declare path text; begin
 perform crow_private.live_actor(p_uid);
 select d.object_key into path from crow_private.academy_submission_documents x
 join crow_private.academy_assignments a on a.id=x.assignment_id
 join public.study_documents d on d.id=x.document_id
 where x.assignment_id=p_assignment and x.student_id=p_student and x.document_id=p_document
 and (p_uid=p_student or crow_private.academy_batch_staff(a.batch_id,p_uid));
 if path is null then raise exception 'Submission access denied' using errcode='42501'; end if;
 return path;
end $$;
revoke all on function public.crow_academy_submission_document(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.crow_academy_submission_document(uuid,uuid,uuid,uuid) to service_role;
create or replace function public.crow_class_control(p_uid uuid,p_id uuid,p_action text,p_target uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s public.learning_sessions; role_name text; begin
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
 if p_target is null or p_target=p_uid or not (
 (s.institute_id is null and exists(select from crow_private.learning_bookings
 where session_id=p_id and learner_id=p_target and status='confirmed'))
 or (s.institute_id is not null and exists(select from crow_private.academy_classes ac
 join crow_private.academy_batches b on b.id=ac.batch_id where ac.session_id=p_id
 and crow_private.academy_enrolled(b.course_id,p_target,b.id))))
 then raise exception 'Invalid student' using errcode='42501'; end if;
 insert into crow_private.class_members(session_id,user_id,publishing,annotating,removed)
 values(p_id,p_target,p_action='publish',p_action='annotate',p_action='remove')
 on conflict(session_id,user_id) do update set
 publishing=case when p_action in ('publish','unpublish','remove') then excluded.publishing and not crow_private.class_members.removed else crow_private.class_members.publishing end,
 annotating=case when p_action in ('annotate','unannotate','remove') then excluded.annotating and not crow_private.class_members.removed else crow_private.class_members.annotating end,
 removed=crow_private.class_members.removed or excluded.removed;
 end if;
 else raise exception 'Invalid action'; end if;
 return jsonb_build_object('role',role_name,'room','crow-class-'||p_id::text,
 'publishing',role_name='teacher' or coalesce((select publishing and not removed from crow_private.class_members where session_id=p_id and user_id=p_uid),false));
end $$;
create or replace function public.crow_learning_impact() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin return jsonb_build_object(
 'sessions',(select count(*) from public.learning_sessions where teacher_id=u and institute_id is null and classroom_state='ended'),
 'learners',(select count(distinct m.user_id) from crow_private.class_members m join public.learning_sessions s on s.id=m.session_id
 where s.teacher_id=u and s.institute_id is null and m.user_id<>u and m.joined_at is not null),
 'teaching_minutes',(select coalesce(floor(sum(extract(epoch from (coalesce(a.left_at,now())-a.joined_at)))/60),0)
 from crow_private.class_attendance a join public.learning_sessions s on s.id=a.session_id
 where s.teacher_id=u and s.institute_id is null and a.user_id=u)); end $$;
create or replace function public.crow_assessment_ranking(p_id uuid) returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 if exists(select from crow_private.academy_assessments where assessment_id=p_id)
 or not exists(select from crow_private.assessments where id=p_id and ranked and status='published'
 and session_id is null) then raise exception 'Ranking unavailable' using errcode='42501'; end if;
 return query select jsonb_build_object('rank',x.rnk,'score',x.score,'is_me',x.learner_id=u) from
 (select z.learner_id,z.score,rank() over(order by z.score desc) rnk from
 (select learner_id,max((result->>'score')::numeric) score from crow_private.assessment_attempts
 where assessment_id=p_id and submitted_at is not null group by learner_id) z) x order by x.rnk limit 100;
end $$;
commit;
