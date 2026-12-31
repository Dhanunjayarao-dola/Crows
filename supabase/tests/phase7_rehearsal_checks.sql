-- Run only inside the rollback-only 013 rehearsal transaction, after migration 013.
-- Uses transaction-local claims and metadata-only fixtures, never creates Auth users.
do $$
declare seller uuid; buyer uuid; other uuid; doc uuid:=gen_random_uuid(); offer uuid; rid uuid;
 req uuid:=gen_random_uuid(); evt uuid:=gen_random_uuid(); e text; s text; l text;
 r jsonb; denied boolean; refund uuid; session_id uuid:=gen_random_uuid(); session_offer uuid; gateway_order uuid; checks integer:=0;
begin
 select p.id into strict seller from public.profiles p join auth.users a on a.id=p.id
 join public.user_roles r on r.user_id=p.id and r.role_code='individual_creator'
 where p.account_status='active' and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now())
 order by p.id limit 1;
 select p.id into strict buyer from public.profiles p join auth.users a on a.id=p.id
 where p.id<>seller and p.account_status='active' and a.email_confirmed_at is not null
 and (a.banned_until is null or a.banned_until<=now()) order by p.id limit 1;
 select p.id into strict other from public.profiles p join auth.users a on a.id=p.id
 where p.id not in (seller,buyer) and p.account_status='active' and a.email_confirmed_at is not null
 order by p.id limit 1;
 select slug into strict e from public.exams order by slug limit 1;
 select slug into strict s from public.subjects order by slug limit 1;
 select code into strict l from public.languages order by code limit 1;
 insert into public.study_documents(id,user_id,title,object_key,byte_size)
 values(doc,seller,'Phase 7 rollback fixture',seller::text||'/'||doc::text||'.pdf',100);
 perform set_config('request.jwt.claim.sub',seller::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',seller,'role','authenticated')::text,true);
 offer:=public.crow_market_offer(jsonb_build_object('category','pdf','sourceId',doc,'title','Rollback fixture',
  'description','Synthetic','exam',e,'subject',s,'topic','Test','language',l,'difficulty','introductory',
  'objectives','Test','pricePaise',1000,'accessPolicy','read','rights',true));
 perform public.crow_market_offer(jsonb_build_object('id',offer,'status','published','rights',true));
 checks:=checks+1;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',buyer,'role','authenticated')::text,true);
 denied:=false; begin perform public.crow_market_order(offer,req); exception when others then denied:=true; end;
 if not denied then raise exception 'Disabled paid checkout allowed'; end if; checks:=checks+1;
 denied:=false; begin perform public.crow_market_file(buyer,offer,false); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Unpaid file access allowed'; end if; checks:=checks+1;
 denied:=false; begin perform public.crow_market_admin('read','{}'); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Financial administration allowed'; end if; checks:=checks+1;
 update crow_private.market_settings set simulation_enabled=true where singleton;
 r:=public.crow_market_order(offer,req); rid:=(r->>'id')::uuid;
 if r->>'status'<>'payment_pending' or (r->>'amount')::bigint<>1000 then raise exception 'Order snapshot invalid'; end if;
 if (public.crow_market_order(offer,req)->>'id')::uuid<>rid then raise exception 'Order replay duplicated'; end if;
 checks:=checks+2;
 perform set_config('request.jwt.claim.sub',other::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other,'role','authenticated')::text,true);
 denied:=false; begin perform public.crow_market_simulate(rid,'captured',evt); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Foreign payment allowed'; end if; checks:=checks+1;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',buyer,'role','authenticated')::text,true);
 if public.crow_market_simulate(rid,'captured',evt)<>'paid' or public.crow_market_simulate(rid,'captured',evt)<>'paid'
 then raise exception 'Capture or replay failed'; end if; checks:=checks+2;
 if public.crow_market_file(buyer,offer,false)->>'path' is null then raise exception 'Purchased file denied'; end if;
 checks:=checks+1;
 denied:=false; begin perform public.crow_market_file(other,offer,false); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Foreign file allowed'; end if; checks:=checks+1;
 if (select sum(amount) from crow_private.market_ledger where order_id=rid)<>1000 then raise exception 'Ledger mismatch'; end if;
 checks:=checks+1;
 perform public.crow_market_review(rid,5,'Synthetic review'); checks:=checks+1;
 denied:=false; begin perform public.crow_market_refund_request(rid,1001,'Excess',gen_random_uuid());
 exception when others then denied:=true; end;
 if not denied then raise exception 'Excess refund accepted'; end if; checks:=checks+1;
 refund:=public.crow_market_refund_request(rid,500,'Test',gen_random_uuid());
 if refund is null then raise exception 'Refund request missing'; end if; checks:=checks+1;
 perform crow_private.market_confirm_refund(refund);
 if not exists(select from crow_private.market_entitlements where order_id=rid and active)
 or not exists(select from crow_private.market_orders where id=rid and status='partially_refunded')
 then raise exception 'Partial refund invalid'; end if; checks:=checks+1;
 refund:=public.crow_market_refund_request(rid,500,'Remainder',gen_random_uuid());
 perform crow_private.market_confirm_refund(refund);
 perform crow_private.market_confirm_refund(refund);
 if exists(select from crow_private.market_entitlements where order_id=rid and active)
 or not exists(select from crow_private.market_orders where id=rid and status='refunded')
 then raise exception 'Full refund or replay invalid'; end if; checks:=checks+1;
 perform set_config('request.jwt.claim.sub',seller::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',seller,'role','authenticated')::text,true);
 insert into public.learning_sessions(id,teacher_id,title,description,exam,subject,topic,language,objectives,difficulty,
 format,starts_at,duration_minutes,price_inr,capacity)
 values(session_id,seller,'Rollback session','Test',e,s,'Test',l,'Test','introductory','individual',now()+interval '1 day',30,20,1);
 session_offer:=public.crow_market_offer(jsonb_build_object('category','session','sourceId',session_id,'title','Rollback session',
  'description','Test','exam',e,'subject',s,'topic','Test','language',l,'difficulty','introductory',
  'objectives','Test','pricePaise',0,'accessPolicy','read','rights',true));
 perform public.crow_market_offer(jsonb_build_object('id',session_offer,'status','published','rights',true));
 update crow_private.market_settings set gateway_test_enabled=true where singleton;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',buyer,'role','authenticated')::text,true);
 r:=public.crow_market_order(session_offer,gen_random_uuid(),'razorpay_test'); gateway_order:=(r->>'id')::uuid;
 perform public.crow_market_gateway_bind(buyer,gateway_order,'order_RollbackTest');
 perform set_config('request.jwt.claim.sub',other::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',other,'role','authenticated')::text,true);
 denied:=false; begin perform public.crow_market_order(session_offer,gen_random_uuid(),'razorpay_test');
 exception when others then denied:=true; end;
 if not denied then raise exception 'Last seat reserved twice'; end if; checks:=checks+1;
 perform set_config('request.jwt.claim.sub',buyer::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',buyer,'role','authenticated')::text,true);
 perform public.crow_market_cancel(gateway_order);
 if public.crow_market_gateway_capture('order_RollbackTest','pay_RollbackTest',2000,'INR')<>'reconciliation'
 then raise exception 'Late capture not reconciled'; end if; checks:=checks+1;
 refund:=public.crow_market_refund_request(gateway_order,2000,'Late capture',gen_random_uuid());
 -- Simulate the broker's verified provider response; no gateway request is made.
 insert into crow_private.market_gateway_refunds values(refund,'rfnd_RollbackTest');
 perform public.crow_market_gateway_refund_confirm('rfnd_RollbackTest','pay_RollbackTest',2000,'INR');
 if not exists(select from crow_private.market_orders where id=gateway_order and status='refunded')
 then raise exception 'Gateway refund reconciliation failed'; end if; checks:=checks+1;
 if has_table_privilege('authenticated','crow_private.market_ledger','SELECT,INSERT,UPDATE,DELETE')
 or has_function_privilege('authenticated','public.crow_market_file(uuid,uuid,boolean)','EXECUTE')
 or has_function_privilege('anon','public.crow_market_order(uuid,uuid,text)','EXECUTE')
 then raise exception 'Financial grants too broad'; end if; checks:=checks+1;
 raise notice 'Phase 7 rollback checks passed: %',checks;
end $$;
