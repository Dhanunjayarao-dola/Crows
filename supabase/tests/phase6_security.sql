-- Transaction-local assertions. Run only within the reviewed rollback rehearsal.
do $$
declare h uuid; v uuid; i uuid; other uuid; c uuid; b uuid; m uuid; cls uuid; q uuid; t uuid; a uuid; d uuid:=gen_random_uuid(); d2 uuid:=gen_random_uuid(); assignment uuid;
 e text; s text; l text; r jsonb; denied boolean; label text:='Phase6 rehearsal '||gen_random_uuid()::text;
begin
 begin
 select p.id into strict h from public.profiles p join auth.users u on u.id=p.id
 where p.account_status='active' and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()) order by p.id limit 1;
 select p.id into strict v from public.profiles p join auth.users u on u.id=p.id
 where p.id<>h and p.account_status='active' and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()) order by p.id limit 1;
 select slug into strict e from public.exams limit 1; select slug into strict s from public.subjects limit 1;
 select code into strict l from public.languages limit 1;
 perform set_config('request.jwt.claim.sub',h::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',h,'role','authenticated')::text,true);
 r:=public.crow_create_institute(jsonb_build_object('name',label,'slug','p6-'||gen_random_uuid()::text,
 'officialEmail','rehearsal@example.invalid','examCategories',jsonb_build_array(e),'teachingLanguages',jsonb_build_array(l)));
 i:=(r->>'id')::uuid;
 perform set_config('request.jwt.claim.sub',v::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v,'role','authenticated')::text,true);
 r:=public.crow_create_institute(jsonb_build_object('name',label||' other','slug','p6-'||gen_random_uuid()::text,
 'officialEmail','other@example.invalid','examCategories',jsonb_build_array(e),'teachingLanguages',jsonb_build_array(l)));
 other:=(r->>'id')::uuid;
 denied:=false; begin perform public.crow_academy_manage(i,'profile','{}'); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Cross-tenant administration allowed'; end if;
 denied:=false; begin perform public.crow_academy_review(i,'approved','Test'); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Non-reviewer verification allowed'; end if;
 insert into public.institute_members(institute_id,user_id,member_role,status,invited_by)
 values(i,v,'institute_faculty','active',h) returning id into m;
 update public.institutes set verification_status='verified' where id=i;
 perform set_config('request.jwt.claim.sub',h::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',h,'role','authenticated')::text,true);
 r:=public.crow_academy_manage(i,'course',jsonb_build_object('title','Test course','description','Test','exams',jsonb_build_array(e),
 'subjects',jsonb_build_array(s),'language',l,'objectives','Test','difficulty','introductory','durationDays',30,'validityDays',30,'priceInr',0));
 c:=(r->>'id')::uuid;
 perform public.crow_academy_manage(i,'status',jsonb_build_object('courseId',c,'status','published'));
 r:=public.crow_academy_manage(i,'batch',jsonb_build_object('courseId',c,'name','Test batch','startsOn',current_date,
 'endsOn',current_date+30,'capacity',2)); b:=(r->>'id')::uuid;
 perform public.crow_academy_manage(i,'faculty',jsonb_build_object('courseId',c,'memberId',m,'batchId',b));
 r:=public.crow_academy_storefront(i);
 if not (r->>'can_manage')::boolean then raise exception 'Owner storefront permission failed'; end if;
 if (public.crow_academy_analytics(i)->>'courses')::integer<>1 then raise exception 'Analytics scope failed'; end if;
 r:=public.crow_academy_manage(i,'module',jsonb_build_object('courseId',c,'title','Module','position',1));
 m:= (r->>'id')::uuid;
 r:=public.crow_academy_manage(i,'lesson',jsonb_build_object('moduleId',m,'title','Notes','position',1,'kind','notes','text','Test'));
 q:=(r->>'id')::uuid;
 select id into strict m from public.institute_members where institute_id=i and user_id=v;
 insert into public.study_documents(id,user_id,title,object_key,byte_size)
 values(d,h,'Temporary academy PDF',h::text||'/'||d::text||'.pdf',1);
 perform public.crow_academy_manage(i,'document',jsonb_build_object('courseId',c,'documentId',d));
 perform public.crow_academy_manage(i,'verification_document',jsonb_build_object('documentId',d));
 r:=public.crow_academy_work(i,'assignment',jsonb_build_object('batchId',b,'title','Test assignment',
 'instructions','Test','dueAt',now()+interval '1 day')); assignment:=(r->>'id')::uuid;
 perform set_config('request.jwt.claim.sub',v::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v,'role','authenticated')::text,true);
 if public.crow_academy_enrol(b)<>'confirmed' then raise exception 'Enrolment failed'; end if;
 if public.crow_academy_document(v,c,d,false) is null then raise exception 'Course PDF denied'; end if;
 denied:=false; begin perform public.crow_academy_document(v,i,d,true);
 exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Verification PDF exposed'; end if;
 denied:=false; begin perform public.crow_academy_work(i,'submit',jsonb_build_object('batchId',b,'assignmentId',assignment,'documentId',d,'body','Test'));
 exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Foreign submission document accepted'; end if;
 insert into public.study_documents(id,user_id,title,object_key,byte_size)
 values(d2,v,'Temporary submission PDF',v::text||'/'||d2::text||'.pdf',1);
 perform public.crow_academy_work(i,'submit',jsonb_build_object('batchId',b,'assignmentId',assignment,'body','Test','documentId',d2));
 if public.crow_academy_submission_document(h,assignment,v,d2) is null then raise exception 'Staff submission PDF denied'; end if;
 perform public.crow_academy_work(i,'complete',jsonb_build_object('lessonId',q));
 if jsonb_array_length(public.crow_academy_workspace(i))<>1 then raise exception 'Student workspace failed'; end if;
 denied:=false; begin perform public.crow_academy_enrol(b); exception when unique_violation then denied:=true; end;
 if not denied then raise exception 'Duplicate enrolment allowed'; end if;
 perform set_config('request.jwt.claim.sub',h::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',h,'role','authenticated')::text,true);
 cls:=public.crow_academy_schedule(b,m,jsonb_build_object('title','Test class','exam',e,'subject',s,'topic','Test',
 'startsAt',now()+interval '5 minutes','durationMinutes',60));
 perform public.crow_academy_enrol(b);
 perform public.crow_class_control(v,cls,'join');
 r:=public.crow_class_control(v,cls,'publish',h);
 if not exists(select from crow_private.class_members where session_id=cls and user_id=h and publishing)
 then raise exception 'Academy participant permission failed'; end if;
 perform set_config('request.jwt.claim.sub',v::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v,'role','authenticated')::text,true);
 if public.crow_class_access(cls)<>'teacher' then raise exception 'Faculty assignment failed'; end if;
 if not exists(select from public.crow_academy_catalog(i,true)) then raise exception 'Faculty catalog failed'; end if;
 denied:=false; begin perform public.crow_academy_manage(i,'status',jsonb_build_object('courseId',c,'status','archived'));
 exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Faculty administration allowed'; end if;
 q:=public.crow_question_create(jsonb_build_object('exam',e,'subject',s,'topic','Test','language',l,'difficulty','introductory',
 'kind','single','prompt','Test','options',jsonb_build_array('A','B'),'answer',jsonb_build_array(0),'explanation','Test'));
 t:=public.crow_academy_assessment_create(jsonb_build_object('courseId',c,'batchId',b,'title','Test exam','exam',e,'subject',s,
 'kind','daily','durationMinutes',10,'marks',2,'negativeMarks',1,'attemptLimit',1,'items',jsonb_build_array(jsonb_build_object('id',q))));
 perform public.crow_assessment_publish(t);
 a:=public.crow_attempt_start(t); r:=public.crow_attempt(a);
 if r::text like '%explanation%' then raise exception 'Answer leak'; end if;
 perform public.crow_attempt(a,'answer',jsonb_build_object('questionId',q,'response',jsonb_build_array(0)));
 r:=public.crow_attempt(a,'submit'); if (r->'result'->>'score')::numeric<>2 then raise exception 'Scoring failed'; end if;
 perform set_config('request.jwt.claim.sub',h::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',h,'role','authenticated')::text,true);
 perform public.crow_academy_manage(i,'revoke_faculty',jsonb_build_object('memberId',m));
 if crow_private.learning_teacher((select x from public.learning_sessions x where x.id=cls),v) then raise exception 'Revoked faculty allowed'; end if;
 perform set_config('request.jwt.claim.sub',v::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',v,'role','authenticated')::text,true);
 denied:=false; begin perform public.crow_assessment_ranking(t); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Academy ranking exposed'; end if;
 raise exception using errcode='P6001',message='Rollback fixtures';
 exception when sqlstate 'P6001' then null; end;
 raise notice 'Phase 6 scoped assertions passed';
end $$;
