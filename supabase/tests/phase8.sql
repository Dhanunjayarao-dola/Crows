-- Run only inside a rollback-only rehearsal on the designated development project.
begin;
set local lock_timeout='5s';
set local statement_timeout='45s';
do $$
declare a uuid; b uuid; thread_id uuid; reply_id uuid; job_id uuid; result jsonb; denied boolean;
begin
 select p.id into strict a from public.profiles p join auth.users u on u.id=p.id
  where p.account_status='active' and u.email_confirmed_at is not null order by p.id limit 1;
 select p.id into strict b from public.profiles p join auth.users u on u.id=p.id
  where p.id<>a and p.account_status='active' and u.email_confirmed_at is not null order by p.id limit 1;
 if has_table_privilege('authenticated','crow_private.community_threads','select')
  or has_function_privilege('anon','public.crow_community(text,jsonb)','execute')
  or has_function_privilege('authenticated','public.crow_phase8_review_document(uuid,uuid,uuid)','execute')
 then raise exception 'Direct access grant exposed'; end if;
 if public.crow_community_file_allowed(a::text||'/'||gen_random_uuid()::text||'.pdf','insert') then
  raise exception 'Anonymous attachment write allowed'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 perform public.crow_preparation_change('roadmap_create',jsonb_build_object('title','Phase8privatefixture',
  'examId',(select id from public.exams order by slug limit 1),'startDate',current_date,'requestKey',gen_random_uuid()));
 if jsonb_array_length(public.crow_search('Phase8privatefixture','{}'))<>0
 then raise exception 'Private preparation appeared in search'; end if;
 thread_id:=(public.crow_community('thread_create',jsonb_build_object('title','Phase 8 rehearsal question',
  'body','Temporary educational question for verification.','exam',(select slug from public.exams order by slug limit 1),
  'subject',(select slug from public.subjects order by slug limit 1),'language',(select code from public.languages order by code limit 1),
  'topic','Temporary topic','kind','question','anonymous',true))#>>'{}')::uuid;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
 if public.crow_community_file_allowed(a::text||'/'||gen_random_uuid()::text||'.pdf','read')
 then raise exception 'Cross-account attachment access'; end if;
 result:=public.crow_community('read',jsonb_build_object('thread',thread_id));
 if result->0->>'author'<>'Anonymous aspirant' or (result->0 ? 'author_id')
 then raise exception 'Anonymous projection leaked'; end if;
 reply_id:=(public.crow_community('reply_create',jsonb_build_object('thread',thread_id,'body','Temporary answer'))#>>'{}')::uuid;
 denied:=false; begin perform public.crow_community('accept',jsonb_build_object('reply',reply_id));
 exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Unauthorized acceptance'; end if;
 denied:=false; begin perform public.crow_community('staff'); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Unauthorized staff access'; end if;
 denied:=false; begin perform public.crow_community('job_verify',jsonb_build_object('id',gen_random_uuid(),'decision','verified','reason','test'));
 exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Unauthorized job verification'; end if;
 denied:=false; begin perform public.crow_community('restrict',jsonb_build_object('id',a,'reason','test denial'));
 exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Unauthorized restriction'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 perform public.crow_community('accept',jsonb_build_object('reply',reply_id));
 perform public.crow_community('vote',jsonb_build_object('reply',reply_id,'enabled',true));
 perform public.crow_community('vote',jsonb_build_object('reply',reply_id,'enabled',true));
 perform public.crow_community('save',jsonb_build_object('thread',thread_id,'enabled',true));
 if (select count(*) from crow_private.community_votes where reply=reply_id)<>1
 then raise exception 'Duplicate vote'; end if;
 if (select count(*) from crow_private.community_notice_keys where reference=thread_id::text||':'||reply_id)<>1
 then raise exception 'Notification deduplication failed'; end if;
 result:=public.crow_search('rehearsal', '{}'::jsonb);
 if not exists(select from jsonb_array_elements(result) x where x->>'id'=thread_id::text)
 then raise exception 'Search relevance failed'; end if;
 insert into crow_private.community_staff values(a,'recruitment'),(a,'moderation');
 job_id:=(public.crow_community('job_submit',jsonb_build_object('organization','Rehearsal fixture',
  'title','Rehearsal notice','notice','TEST-ONLY','category','other','published',current_date,
  'opens',current_date,'closes',current_date+2,'details','{}'::jsonb,'official_url','https://example.invalid/test'))#>>'{}')::uuid;
 denied:=false; begin perform public.crow_community('job_verify',jsonb_build_object('id',job_id,'decision','verified','reason','test review'));
 exception when others then denied:=true; end;
 if not denied then raise exception 'Self verification allowed'; end if;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',b,'role','authenticated')::text,true);
 insert into crow_private.community_staff values(b,'recruitment');
 perform public.crow_community('job_verify',jsonb_build_object('id',job_id,'decision','verified','reason','Rehearsal only'));
 perform public.crow_community('job_save',jsonb_build_object('id',job_id,'state','interested'));
 perform public.crow_community('sync'); perform public.crow_community('sync');
 if (select count(*) from crow_private.community_notice_keys where user_id=b and kind='job_deadline' and reference like job_id::text||':%')<>1
 then raise exception 'Deadline deduplication failed'; end if;
 perform public.crow_community('job_update',jsonb_build_object('id',job_id,'published',current_date,'opens',current_date,
  'closes',current_date+3,'official_url','https://example.invalid/test','details','{}'::jsonb,'reason','Rehearsal update'));
 if (select count(*) from crow_private.community_notice_keys where user_id=b and kind='job_update'
  and reference like job_id::text||':%')<>1 then raise exception 'Update notification missing'; end if;
 perform set_config('request.jwt.claim.sub',a::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
 if exists(select from crow_private.recruitment_saves where listing=job_id and user_id=a)
 then raise exception 'Save isolation failed'; end if;
 perform public.crow_community('moderate',jsonb_build_object('type','thread','id',thread_id,'reason','Rehearsal only'));
 if exists(select from jsonb_array_elements(public.crow_search('rehearsal','{}')) x where x->>'id'=thread_id::text)
 then raise exception 'Hidden content searchable'; end if;
end $$;
rollback;
