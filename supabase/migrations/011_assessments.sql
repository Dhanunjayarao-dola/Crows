-- Phase 5 assessment engine. Published question sets are immutable.
begin;
create table crow_private.assessment_questions (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id),
 exam text not null references public.exams(slug), subject text not null references public.subjects(slug),
 topic text not null check(length(topic) between 1 and 160), language text not null references public.languages(code),
 difficulty text not null check(difficulty in ('introductory','intermediate','advanced')),
 source_type text not null check(source_type in ('original','verified_pyq')),
 source_reference text not null default '' check(length(source_reference)<=1000),
 kind text not null check(kind in ('single','multiple','numeric')),
 prompt text not null check(length(prompt) between 1 and 5000),
 options jsonb not null default '[]' check(jsonb_typeof(options)='array'),
 answer jsonb not null, explanation text not null check(length(explanation) between 1 and 5000),
 created_at timestamptz not null default now()
);
create index assessment_question_owner on crow_private.assessment_questions(owner_id,created_at);
create table crow_private.assessments (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id),
 title text not null check(length(title) between 3 and 140), description text not null default '' check(length(description)<=3000),
 exam text not null references public.exams(slug), subject text not null references public.subjects(slug),
 kind text not null check(kind in ('mock','pyq','subject','topic','sectional','daily','mentor','classroom')),
 duration_minutes integer not null check(duration_minutes between 1 and 360),
 marks numeric(8,2) not null check(marks>0), negative_marks numeric(8,2) not null check(negative_marks>=0),
 attempt_limit integer not null check(attempt_limit between 1 and 100),
 section_rules jsonb not null default '{}' check(jsonb_typeof(section_rules)='object'), random_order boolean not null default false,
 opens_at timestamptz, closes_at timestamptz, ranked boolean not null default false,
 status text not null check(status in ('draft','published','closed')) default 'draft',
 session_id uuid references public.learning_sessions(id), created_at timestamptz not null default now(),
 check(closes_at is null or opens_at is null or closes_at>opens_at)
);
create table crow_private.assessment_items (
 assessment_id uuid references crow_private.assessments(id), question_id uuid references crow_private.assessment_questions(id),
 position integer not null check(position between 1 and 500), section_name text not null default '' check(length(section_name)<=100),
 primary key(assessment_id,position), unique(assessment_id,question_id)
);
create table crow_private.assessment_attempts (
 id uuid primary key default gen_random_uuid(), assessment_id uuid not null references crow_private.assessments(id),
 learner_id uuid not null references public.profiles(id), started_at timestamptz not null default now(),
 expires_at timestamptz not null, question_order uuid[] not null, submitted_at timestamptz, result jsonb,
 check((submitted_at is null)=(result is null))
);
create unique index one_open_assessment_attempt on crow_private.assessment_attempts(assessment_id,learner_id) where submitted_at is null;
create index assessment_attempt_history on crow_private.assessment_attempts(learner_id,started_at desc);
create table crow_private.assessment_answers (
 attempt_id uuid references crow_private.assessment_attempts(id), question_id uuid references crow_private.assessment_questions(id),
 response jsonb, review boolean not null default false, primary key(attempt_id,question_id)
);
do $$ declare t text; begin
 foreach t in array array['assessment_questions','assessments','assessment_items','assessment_attempts','assessment_answers'] loop
 execute 'alter table crow_private.'||t||' enable row level security';
 execute 'revoke all on crow_private.'||t||' from public,anon,authenticated';
 end loop;
end $$;

create function public.crow_question_create(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); result uuid; k text:=p->>'kind'; opts jsonb:=coalesce(p->'options','[]');
begin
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
create function public.crow_assessment_create(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); result uuid; item jsonb; n integer:=0; q uuid;
begin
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
 return result;
end $$;
create function public.crow_assessment_publish(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); begin
 update crow_private.assessments set status='published' where id=p_id and owner_id=u and status='draft';
 if not found then raise exception 'Publish denied' using errcode='42501'; end if;
end $$;
create function public.crow_assessment_list() returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 return query select to_jsonb(a)||jsonb_build_object('question_count',(select count(*) from crow_private.assessment_items i where i.assessment_id=a.id))
 from crow_private.assessments a where a.owner_id=u or (a.status='published' and
 (a.session_id is null or exists(select from public.learning_sessions s where s.id=a.session_id and
 (crow_private.learning_teacher(s,u) or exists(select from crow_private.learning_bookings b where b.session_id=s.id and b.learner_id=u and b.status='confirmed')))))
 order by a.created_at desc limit 200;
end $$;
-- Scores against the frozen published question set. Never accepts client scores.
create function crow_private.score_attempt(p_attempt uuid) returns void language plpgsql security definer set search_path='' as $$
declare a crow_private.assessment_attempts; test crow_private.assessments; q record; response jsonb;
 correct boolean; positive numeric; negative numeric; n_correct integer:=0; n_wrong integer:=0; n_blank integer:=0; score numeric:=0;
 details jsonb:='[]'; groups jsonb:='{}'; begin
 select * into a from crow_private.assessment_attempts where id=p_attempt for update;
 if not found or a.submitted_at is not null then return; end if;
 select * into test from crow_private.assessments where id=a.assessment_id;
 for q in select qq.*,i.position,i.section_name from crow_private.assessment_items i join crow_private.assessment_questions qq on qq.id=i.question_id
 where i.assessment_id=test.id order by i.position loop
 positive:=coalesce((test.section_rules->q.section_name->>'marks')::numeric,test.marks);
 negative:=coalesce((test.section_rules->q.section_name->>'negativeMarks')::numeric,test.negative_marks);
 select x.response into response from crow_private.assessment_answers x where x.attempt_id=a.id and x.question_id=q.id;
 if response is null or response='null'::jsonb then n_blank:=n_blank+1; correct:=null;
 else
 if q.kind='multiple' then
 select coalesce(jsonb_agg(v order by v::text),'[]')=(select coalesce(jsonb_agg(w order by w::text),'[]') from jsonb_array_elements(q.answer) w)
 into correct from jsonb_array_elements(case when jsonb_typeof(response)='array' then response else '[]'::jsonb end) v;
 else correct:=response=q.answer; end if;
 if correct then n_correct:=n_correct+1;score:=score+positive;
 else n_wrong:=n_wrong+1;score:=score-negative; end if;
 end if;
 details:=details||jsonb_build_array(jsonb_build_object('id',q.id,'topic',q.topic,'subject',q.subject,'correct',correct,
 'answer',q.answer,'explanation',q.explanation,'response',response));
 end loop;
 update crow_private.assessment_attempts set submitted_at=least(now(),a.expires_at),
 result=jsonb_build_object('score',score,'correct',n_correct,'incorrect',n_wrong,'unanswered',n_blank,
 'accuracy',case when n_correct+n_wrong=0 then 0 else round(100.0*n_correct/(n_correct+n_wrong),2) end,
 'seconds',greatest(0,extract(epoch from least(now(),a.expires_at)-a.started_at)::integer),'details',details,
 'performance',(select coalesce(jsonb_agg(to_jsonb(g)),'[]') from
 (select d->>'subject' subject,d->>'topic' topic,count(*) total,count(*) filter(where d->>'correct'='true') correct
 from jsonb_array_elements(details) d group by 1,2) g)) where id=a.id;
end $$;
create function public.crow_attempt_start(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); t crow_private.assessments; a crow_private.assessment_attempts; result uuid;
begin
 select * into t from crow_private.assessments where id=p_id for update;
 if not found or t.status<>'published' or (t.opens_at is not null and now()<t.opens_at)
 or (t.closes_at is not null and now()>=t.closes_at) then raise exception 'Assessment unavailable' using errcode='42501'; end if;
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
create function public.crow_attempt(p_id uuid,p_action text default 'read',p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); a crow_private.assessment_attempts; v_question crow_private.assessment_questions; response jsonb;
begin
 select * into a from crow_private.assessment_attempts where id=p_id and learner_id=u for update;
 if not found then raise exception 'Attempt unavailable' using errcode='42501'; end if;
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
create function public.crow_attempt_history() returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin return query select jsonb_build_object('id',a.id,'title',t.title,'started_at',a.started_at,
 'submitted_at',a.submitted_at,'score',a.result->'score') from crow_private.assessment_attempts a
 join crow_private.assessments t on t.id=a.assessment_id where a.learner_id=u order by a.started_at desc limit 100; end $$;
create function public.crow_assessment_ranking(p_id uuid) returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 if not exists(select from crow_private.assessments where id=p_id and ranked and status='published'
 and session_id is null) then raise exception 'Ranking unavailable' using errcode='42501'; end if;
 return query select jsonb_build_object('rank',x.rnk,'score',x.score,'is_me',x.learner_id=u) from
 (select z.learner_id,z.score,rank() over(order by z.score desc) rnk from
 (select learner_id,max((result->>'score')::numeric) score from crow_private.assessment_attempts
 where assessment_id=p_id and submitted_at is not null group by learner_id) z) x order by x.rnk limit 100;
end $$;
revoke all on function crow_private.score_attempt(uuid) from public,anon,authenticated;
revoke all on function public.crow_question_create(jsonb),public.crow_assessment_create(jsonb),public.crow_assessment_publish(uuid),
 public.crow_assessment_list(),public.crow_attempt_start(uuid),public.crow_attempt(uuid,text,jsonb),
 public.crow_attempt_history(),public.crow_assessment_ranking(uuid) from public,anon,authenticated;
grant execute on function public.crow_question_create(jsonb),public.crow_assessment_create(jsonb),public.crow_assessment_publish(uuid),
 public.crow_assessment_list(),public.crow_attempt_start(uuid),public.crow_attempt(uuid,text,jsonb),
 public.crow_attempt_history(),public.crow_assessment_ranking(uuid) to authenticated;

create function public.crow_question_list() returns setof jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); begin
 return query select to_jsonb(q) from crow_private.assessment_questions q where owner_id=u order by created_at desc limit 500;
end $$;
revoke all on function public.crow_question_list() from public,anon,authenticated;
grant execute on function public.crow_question_list() to authenticated;
commit;
