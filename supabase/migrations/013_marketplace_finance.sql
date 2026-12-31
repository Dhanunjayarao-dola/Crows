-- Phase 7. Development simulation is disabled until explicitly configured by a database operator.
begin;
set local lock_timeout='5s';
create table crow_private.market_settings (
 singleton boolean primary key default true check(singleton),
 simulation_enabled boolean not null default false,
 gateway_test_enabled boolean not null default false,
 fee_allocation jsonb,
 refund_policy jsonb not null default '{"creatorCancellation":"full","unfulfillable":"full","duplicate":"full","student24h":"full","other":"review"}',
 min_paid_paise bigint not null default 100 check(min_paid_paise>0),
 max_paid_paise bigint not null default 10000000 check(max_paid_paise>=min_paid_paise)
);
insert into crow_private.market_settings(singleton) values(true);
create table crow_private.market_pricing (
 label text primary key, low_paise bigint not null check(low_paise>=0), high_paise bigint not null check(high_paise>=low_paise)
);
insert into crow_private.market_pricing values
 ('short_notes',500,1900),('detailed_pdf',1000,4900),('roadmap',1000,2900),('assessment',500,1500),
 ('test_series',2900,9900),('group_30',500,1000),('group_60',1000,2000),
 ('individual_30',2000,3000),('individual_60',3000,5000),('monthly_group',9900,19900),
 ('monthly_individual',19900,39900);
create table crow_private.market_rates (
 id uuid primary key default gen_random_uuid(), category text not null,
 bps integer not null check(bps between 0 and 10000), effective_at timestamptz not null,
 created_by uuid references public.profiles(id), reason text not null,
 unique(category,effective_at)
);
insert into crow_private.market_rates(category,bps,effective_at,reason)
select x,case when x='course' then 1000 when x in ('session','package','mentorship') then 2000 else 1500 end,
 '2020-01-01 UTC','Initial proposed business rate'
from unnest(array['pdf','formula','revision','question_bank','pyq','roadmap','timetable','assessment','test_series','session','package','mentorship','course']) x;
create table crow_private.market_offers (
 id uuid primary key default gen_random_uuid(), seller_id uuid not null references public.profiles(id),
 institute_id uuid references public.institutes(id), category text not null check(category in
 ('pdf','formula','revision','question_bank','pyq','roadmap','timetable','assessment','test_series','session','package','mentorship','course')),
 source_id uuid not null, preview_document uuid references public.study_documents(id),
 title text not null check(length(title) between 3 and 140), description text not null check(length(description) between 1 and 3000),
 exam text not null references public.exams(slug), subject text not null references public.subjects(slug),
 topic text not null check(length(topic) between 1 and 160), language text not null references public.languages(code),
 difficulty text not null check(difficulty in ('introductory','intermediate','advanced')),
 objectives text not null check(length(objectives) between 1 and 2000),
 price_paise bigint not null check(price_paise between 0 and 10000000),
 access_policy text not null check(access_policy in ('read','download')),
 cover_style text not null default 'book' check(cover_style in ('book','notes','formula','graph')),
 rights_attested boolean not null check(rights_attested),
 content_snapshot jsonb not null default '{}',
 status text not null default 'draft' check(status in ('draft','published','unpublished','suspended','archived')),
 included_sessions uuid[] not null default '{}', validity_days integer not null default 30 check(validity_days between 1 and 365),
 created_at timestamptz not null default now(), unique(category,source_id)
);
create index market_discovery on crow_private.market_offers(status,exam,subject,created_at desc);
create table crow_private.market_orders (
 id uuid primary key default gen_random_uuid(), buyer uuid not null references public.profiles(id),
 offer_id uuid not null references crow_private.market_offers(id), seller uuid not null references public.profiles(id),
 institute_id uuid references public.institutes(id), category text not null, title text not null,
 source_id uuid not null, amount bigint not null check(amount>=0), currency text not null check(currency='INR'),
 rate_id uuid not null references crow_private.market_rates(id), bps integer not null check(bps between 0 and 10000),
 commission bigint not null check(commission between 0 and amount), policy jsonb not null,
 processing_fee bigint check(processing_fee>=0), tax bigint check(tax>=0),
 settlement_adjustment bigint, fee_allocation jsonb,
 environment text not null check(environment in ('free','simulation','razorpay_test')),
 status text not null check(status in ('created','payment_pending','authorized','paid','failed','expired','cancelled','partially_refunded','refunded','disputed','reconciliation')),
 request_key uuid not null, expires_at timestamptz not null, created_at timestamptz not null default now(),
 unique(buyer,request_key)
);
create index market_order_buyer on crow_private.market_orders(buyer,created_at desc);
create index market_order_seller on crow_private.market_orders(seller,created_at desc);
create table crow_private.market_reservations (
 order_id uuid primary key references crow_private.market_orders(id), offer_id uuid not null references crow_private.market_offers(id),
 expires_at timestamptz not null, released boolean not null default false
);
create index market_reservation_active on crow_private.market_reservations(offer_id,expires_at) where not released;
create table crow_private.market_attempts (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references crow_private.market_orders(id),
 provider text not null check(provider in ('simulation','razorpay_test')), event_key text not null unique,
 outcome text not null check(outcome in ('captured','failed')), created_at timestamptz not null default now()
);
create table crow_private.market_gateway_orders (
 order_id uuid primary key references crow_private.market_orders(id), provider_order text not null unique
);
create table crow_private.market_entitlements (
 order_id uuid primary key references crow_private.market_orders(id), buyer uuid not null references public.profiles(id),
 offer_id uuid not null references crow_private.market_offers(id), active boolean not null default true,
 remaining integer not null default 1 check(remaining>=0), valid_until timestamptz not null, created_at timestamptz not null default now()
);
create unique index market_active_purchase on crow_private.market_entitlements(buyer,offer_id) where active;
create table crow_private.market_consumption (
 order_id uuid references crow_private.market_entitlements(order_id), session_id uuid references public.learning_sessions(id),
 restored boolean not null default false, created_at timestamptz not null default now(), primary key(order_id,session_id)
);
-- Each immutable entry represents equal debit and credit amounts in INR paise.
create table crow_private.market_ledger (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references crow_private.market_orders(id),
 reference text not null unique, debit text not null, credit text not null,
 amount bigint not null check(amount>0), environment text not null check(environment in ('free','simulation','razorpay_test')),
 created_at timestamptz not null default now(), check(debit<>credit)
);
create table crow_private.market_refunds (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references crow_private.market_orders(id),
 requested_by uuid not null references public.profiles(id), amount bigint not null check(amount>0),
 reason text not null check(length(reason) between 1 and 1000), status text not null default 'requested'
 check(status in ('requested','processing','rejected','confirmed')), request_key uuid not null unique, created_at timestamptz not null default now()
);
create table crow_private.market_gateway_refunds (
 refund_id uuid primary key references crow_private.market_refunds(id), provider_refund text not null unique
);
create table crow_private.market_reviews (
 order_id uuid primary key references crow_private.market_entitlements(order_id),
 rating integer not null check(rating between 1 and 5), body text not null check(length(body)<=1000),
 created_at timestamptz not null default now()
);
create table crow_private.market_disputes (
 id uuid primary key default gen_random_uuid(), order_id uuid not null unique references crow_private.market_orders(id),
 reporter uuid not null references public.profiles(id), reason text not null check(length(reason) between 1 and 1000),
 previous_status text not null check(previous_status in ('paid','partially_refunded')),
 status text not null default 'open' check(status in ('open','resolved')), resolution text,
 created_at timestamptz not null default now()
);
-- Read-only placeholders for provider-confirmed settlement records. No payout operation is enabled.
create table crow_private.market_settlements (
 id uuid primary key default gen_random_uuid(), seller uuid not null references public.profiles(id),
 institute_id uuid references public.institutes(id), amount bigint not null check(amount>=0),
 status text not null check(status in ('pending','eligible','reserved','settled','reversed','disputed')),
 environment text not null check(environment in ('simulation','razorpay_test')), created_at timestamptz not null default now()
);
create table crow_private.market_reports (
 id uuid primary key default gen_random_uuid(), offer_id uuid not null references crow_private.market_offers(id),
 reporter uuid not null references public.profiles(id), reason text not null check(length(reason) between 1 and 1000),
 status text not null default 'open' check(status in ('open','resolved')), created_at timestamptz not null default now()
);
create table crow_private.market_audit (
 id uuid primary key default gen_random_uuid(), actor uuid references public.profiles(id),
 action text not null, target uuid, details jsonb not null default '{}', created_at timestamptz not null default now()
);
create table crow_private.market_notices (
 user_id uuid references public.profiles(id), kind text not null, reference uuid not null,
 primary key(user_id,kind,reference)
);
do $$ declare t text; begin
 foreach t in array array['market_settings','market_pricing','market_rates','market_offers','market_orders','market_reservations',
 'market_attempts','market_gateway_orders','market_gateway_refunds','market_entitlements','market_consumption','market_ledger','market_refunds',
 'market_reviews','market_disputes','market_settlements','market_reports','market_audit','market_notices'] loop
 execute 'alter table crow_private.'||t||' enable row level security';
 execute 'revoke all on crow_private.'||t||' from public,anon,authenticated';
 end loop;
end $$;
create function crow_private.market_immutable() returns trigger language plpgsql set search_path='' as $$
begin raise exception 'Financial history is immutable' using errcode='42501'; end $$;
create trigger market_ledger_immutable before update or delete on crow_private.market_ledger
for each row execute function crow_private.market_immutable();
create trigger market_rate_immutable before update or delete on crow_private.market_rates
for each row execute function crow_private.market_immutable();
create function crow_private.market_admin(u uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.user_roles where user_id=u and role_code='platform_admin')
$$;
create function crow_private.market_seller(o crow_private.market_offers,u uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select case when o.institute_id is null then o.seller_id=u else crow_private.academy_admin(o.institute_id,u) end
$$;
-- Validate linked source and derive its authoritative price and capacity.
create function crow_private.market_source(o crow_private.market_offers) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare price bigint:=o.price_paise; cap integer; used bigint:=0; valid boolean:=false;
begin
 if o.category in ('pdf','formula','revision','question_bank','pyq') then
   select exists(select from public.study_documents d where d.id=o.source_id and d.user_id=o.seller_id) into valid;
 elsif o.category in ('roadmap','timetable') then
   select exists(select from public.personal_roadmaps r where r.id=o.source_id and r.user_id=o.seller_id and r.status<>'archived') into valid;
 elsif o.category in ('assessment','test_series') then
   select exists(select from crow_private.assessments a where a.id=o.source_id and a.owner_id=o.seller_id and a.status='published') into valid;
 elsif o.category='session' then
   select round(s.price_inr*100)::bigint,s.capacity into price,cap from public.learning_sessions s
   where s.id=o.source_id and s.teacher_id=o.seller_id and s.institute_id is null and s.status='open' and s.starts_at>now();
   valid:=found;
   select count(*) into used from crow_private.learning_bookings where session_id=o.source_id and status='confirmed';
 elsif o.category='course' then
   select round(c.price_inr*100)::bigint,b.capacity into price,cap
   from crow_private.academy_batches b join crow_private.academy_courses c on c.id=b.course_id
   join public.institutes i on i.id=c.institute_id
   where b.id=o.source_id and c.institute_id=o.institute_id and c.status='published'
    and i.verification_status='verified' and b.ends_on>=current_date;
   valid:=found;
   select count(*) into used from crow_private.academy_enrolments where batch_id=o.source_id and status='confirmed';
 elsif o.category in ('package','mentorship') then
   valid:=cardinality(o.included_sessions)>0 and cardinality(o.included_sessions)<=100
    and (select count(distinct id) from public.learning_sessions where id=any(o.included_sessions)
      and teacher_id=o.seller_id and institute_id is null and status='open' and price_inr>0 and starts_at>now())=cardinality(o.included_sessions);
 end if;
 return jsonb_build_object('valid',valid,'price',price,'capacity',cap,'used',used);
end $$;

-- Order snapshots cannot be rewritten, including by privileged application code.
create function crow_private.market_order_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if (to_jsonb(new)-'status') is distinct from (to_jsonb(old)-'status') then
  raise exception 'Order snapshot is immutable' using errcode='42501'; end if;
 return new;
end $$;
create trigger market_order_snapshot before update on crow_private.market_orders
for each row execute function crow_private.market_order_guard();
create function crow_private.market_enabled() returns boolean language sql stable security definer set search_path='' as $$
 select simulation_enabled from crow_private.market_settings where singleton
$$;
create function crow_private.market_access(u uuid,cat text,src uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from crow_private.market_entitlements e join crow_private.market_orders r on r.id=e.order_id
 join crow_private.market_offers o on o.id=e.offer_id
 where e.buyer=u and e.active and e.valid_until>now() and r.category=cat and r.source_id=src
 and o.status='published' and r.status in ('paid','partially_refunded') and (r.environment='free' or
   (r.environment='simulation' and crow_private.market_enabled()) or
   (r.environment='razorpay_test' and (select gateway_test_enabled from crow_private.market_settings where singleton))))
$$;
-- Call while holding the source row lock. Both booking APIs lock the same source rows.
create function crow_private.market_capacity(o crow_private.market_offers,excluded uuid default null) returns boolean
language plpgsql security definer set search_path='' as $$
declare s jsonb; reserved bigint; sold bigint;
begin
 if o.category='session' then
  perform 1 from public.learning_sessions where id=o.source_id for update;
 elsif o.category='course' then
  perform 1 from crow_private.academy_batches where id=o.source_id for update;
 end if;
 s:=crow_private.market_source(o);
 if not coalesce((s->>'valid')::boolean,false) then return false; end if;
 if s->>'capacity' is null then return true; end if;
 select count(*) into reserved from crow_private.market_reservations r join crow_private.market_orders z on z.id=r.order_id
 where r.offer_id=o.id and not r.released and r.expires_at>now() and (excluded is null or r.order_id<>excluded);
 select count(*) into sold from crow_private.market_entitlements e join crow_private.market_orders z on z.id=e.order_id
 where e.offer_id=o.id and e.active and e.valid_until>now() and z.status in ('paid','partially_refunded','disputed');
 if o.category='session' then
  select sold+count(*) into sold from crow_private.market_consumption c
  join crow_private.market_entitlements e on e.order_id=c.order_id join crow_private.market_orders z on z.id=e.order_id
  where c.session_id=o.source_id and not c.restored and e.active and e.valid_until>now()
   and z.status in ('paid','partially_refunded','disputed');
 end if;
 return (s->>'used')::bigint+reserved+sold < (s->>'capacity')::bigint;
end $$;
create function crow_private.market_fulfill(rid uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare r crow_private.market_orders; o crow_private.market_offers; units integer;
begin
 select * into strict r from crow_private.market_orders where id=rid for update;
 select * into strict o from crow_private.market_offers where id=r.offer_id for update;
 if o.status<>'published' or not crow_private.market_capacity(o,rid) then
  update crow_private.market_orders set status='reconciliation' where id=rid;
  update crow_private.market_reservations set released=true where order_id=rid;
  return false;
 end if;
 update crow_private.market_orders set status='paid' where id=rid;
 units:=case when o.category in ('package','mentorship') then cardinality(o.included_sessions) else 1 end;
 insert into crow_private.market_entitlements(order_id,buyer,offer_id,remaining,valid_until)
 values(rid,r.buyer,o.id,units,now()+make_interval(days=>o.validity_days));
 insert into public.notifications(user_id,category,title,body,action_url)
 values(o.seller_id,'market','New resource sale',r.title,'/market/earnings');
 insert into public.notifications(user_id,category,title,body,action_url)
 values(r.buyer,'market','Purchase confirmed',r.title,'/market/library');
 update crow_private.market_reservations set released=true where order_id=rid;
 if r.amount>0 then
  if r.amount-r.commission>0 then
   insert into crow_private.market_ledger(order_id,reference,debit,credit,amount,environment)
   values(rid,rid::text||':seller','payment_clearing','seller_payable',r.amount-r.commission,r.environment);
  end if;
  if r.commission>0 then
   insert into crow_private.market_ledger(order_id,reference,debit,credit,amount,environment)
   values(rid,rid::text||':commission','payment_clearing','platform_commission',r.commission,r.environment);
  end if;
 end if;
 return true;
end $$;
create function public.crow_market_order(offer uuid, request uuid, provider text default 'simulation') returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); o crow_private.market_offers; r crow_private.market_orders;
 rate crow_private.market_rates; cfg crow_private.market_settings; price bigint; rid uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(u::text,71));
 select * into r from crow_private.market_orders where buyer=u and request_key=request;
 if found then
  if r.offer_id<>offer or (r.environment<>'free' and r.environment<>provider) then raise exception 'Request key conflict'; end if;
  return jsonb_build_object('id',r.id,'status',r.status,'environment',r.environment,'amount',r.amount);
 end if;
 if (select count(*) from crow_private.market_orders where buyer=u and created_at>now()-interval '5 minutes')>=30 then
  raise exception 'Checkout rate limit exceeded' using errcode='P0001'; end if;
 select * into o from crow_private.market_offers where id=offer for update;
 if not found or o.status<>'published' or crow_private.market_seller(o,u) then
  raise exception 'Offer unavailable' using errcode='42501'; end if;
 if not crow_private.market_capacity(o) then raise exception 'Offer unavailable or full'; end if;
 if (o.category='session' and exists(select from crow_private.learning_bookings where session_id=o.source_id and learner_id=u and status='confirmed'))
 or (o.category='course' and exists(select from crow_private.academy_enrolments where batch_id=o.source_id and student_id=u and status='confirmed'))
 then raise exception 'Already booked or enrolled'; end if;
 price:=(crow_private.market_source(o)->>'price')::bigint;
 select * into strict cfg from crow_private.market_settings where singleton;
 if price is null or price<0 or price>cfg.max_paid_paise or (price>0 and price<cfg.min_paid_paise) then
  raise exception 'Price outside configured limits'; end if;
 if provider not in ('simulation','razorpay_test') or
 (price>0 and not (case when provider='simulation' then cfg.simulation_enabled else cfg.gateway_test_enabled end))
 then raise exception 'Paid checkout is disabled'; end if;
 update crow_private.market_entitlements set active=false where buyer=u and offer_id=offer and active and valid_until<=now();
 if exists(select from crow_private.market_entitlements where buyer=u and offer_id=offer and active)
 or exists(select from crow_private.market_orders where buyer=u and offer_id=offer and status in ('created','payment_pending','authorized') and expires_at>now())
 then raise exception 'Already purchased or pending'; end if;
 select * into strict rate from crow_private.market_rates where category=o.category and effective_at<=now() order by effective_at desc limit 1;
 insert into crow_private.market_orders(buyer,offer_id,seller,institute_id,category,title,source_id,amount,currency,rate_id,bps,commission,
 policy,fee_allocation,environment,status,request_key,expires_at)
 values(u,o.id,o.seller_id,o.institute_id,o.category,o.title,o.source_id,price,'INR',rate.id,rate.bps,
 round(price::numeric*rate.bps/10000)::bigint,
 cfg.refund_policy,cfg.fee_allocation,
 case when price=0 then 'free' else provider end,'created',request,now()+interval '15 minutes') returning id into rid;
 insert into crow_private.market_reservations(order_id,offer_id,expires_at) values(rid,offer,now()+interval '15 minutes');
 if price=0 then perform crow_private.market_fulfill(rid);
 else update crow_private.market_orders set status='payment_pending' where id=rid; end if;
 select * into strict r from crow_private.market_orders where id=rid;
 return jsonb_build_object('id',r.id,'status',r.status,'environment',r.environment,'amount',r.amount);
end $$;
-- Explicit development simulation only. No gateway result or production entitlement can be asserted here.
create function public.crow_market_simulate(rid uuid,outcome text,event_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); r crow_private.market_orders; a crow_private.market_attempts; ok boolean;
begin
 if not crow_private.market_enabled() or outcome not in ('captured','failed') then
  raise exception 'Simulation disabled' using errcode='42501'; end if;
 select * into r from crow_private.market_orders where id=rid and buyer=u for update;
 if not found or r.environment<>'simulation' then raise exception 'Order denied' using errcode='42501'; end if;
 select * into a from crow_private.market_attempts where event_key=event_id::text;
 if found then
  if a.order_id<>rid or a.outcome<>outcome then raise exception 'Event conflict'; end if;
  return r.status;
 end if;
 if r.status<>'payment_pending' then raise exception 'Order cannot be processed'; end if;
 insert into crow_private.market_attempts(order_id,provider,event_key,outcome) values(rid,'simulation',event_id::text,outcome);
 if outcome='failed' then
  update crow_private.market_orders set status='failed' where id=rid;
  update crow_private.market_reservations set released=true where order_id=rid;
  return 'failed';
 end if;
 -- A late capture may fulfil only if capacity is still available, otherwise reconciliation is required.
 ok:=crow_private.market_fulfill(rid);
 return case when ok then 'paid' else 'reconciliation' end;
end $$;
create function public.crow_market_cancel(rid uuid) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); r crow_private.market_orders; begin
 update crow_private.market_orders set status='cancelled' where id=rid and buyer=u and status in ('created','payment_pending');
 if not found then raise exception 'Cancellation denied' using errcode='42501'; end if;
 select * into strict r from crow_private.market_orders where id=rid;
 update crow_private.market_reservations set released=true where order_id=rid;
 insert into public.notifications(user_id,category,title,body,action_url)
 values(u,'market','Checkout cancelled',r.title,'/market/library');
end $$;
create function public.crow_market_history() returns setof jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 -- Deliver reminders on the next authenticated library visit, once per reference.
 with due as (
  select 'package_expiry' kind,e.order_id ref,'Package expires soon' title,o.title body
  from crow_private.market_entitlements e join crow_private.market_offers o on o.id=e.offer_id
  where e.buyer=u and e.active and o.category in ('package','mentorship')
   and e.valid_until between now() and now()+interval '3 days'
  union all
  select 'upcoming_session',s.id,'Upcoming session',s.title from public.learning_sessions s
  where s.starts_at between now() and now()+interval '1 day' and
   (crow_private.market_access(u,'session',s.id) or crow_private.market_package_access(u,s.id))
 ), added as (
  insert into crow_private.market_notices(user_id,kind,reference) select u,kind,ref from due
  on conflict do nothing returning kind,reference
 ) insert into public.notifications(user_id,category,title,body,action_url)
 select u,'market',d.title,d.body,'/market/library' from due d join added a on a.kind=d.kind and a.reference=d.ref;
 return query select to_jsonb(r)-'request_key' from crow_private.market_orders r where r.buyer=u order by r.created_at desc;
end $$;
create function public.crow_market_review(rid uuid,rating integer,body text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 if not exists(select from crow_private.market_entitlements e join crow_private.market_orders r on r.id=e.order_id
  where e.order_id=rid and e.buyer=u and e.active and r.status in ('paid','partially_refunded'))
 then raise exception 'Purchase required' using errcode='42501'; end if;
 insert into crow_private.market_reviews values(rid,rating,body,now())
 on conflict(order_id) do update set rating=excluded.rating,body=excluded.body;
end $$;
create function public.crow_market_report(offer uuid,reason text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 if not exists(select from crow_private.market_offers where id=offer and status='published') then raise exception 'Offer unavailable'; end if;
 insert into crow_private.market_reports(offer_id,reporter,reason) values(offer,u,reason);
end $$;
create function public.crow_market_dispute(rid uuid,reason text) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); r crow_private.market_orders; begin
 select * into strict r from crow_private.market_orders where id=rid and buyer=u for update;
 if r.status not in ('paid','partially_refunded') or exists(select from crow_private.market_refunds
  where order_id=rid and status in ('requested','processing')) then raise exception 'Dispute unavailable'; end if;
 insert into crow_private.market_disputes(order_id,reporter,reason,previous_status) values(rid,u,reason,r.status);
 update crow_private.market_orders set status='disputed' where id=rid;
end $$;
create function public.crow_market_refund_request(rid uuid,amount bigint,reason text,key uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); r crow_private.market_orders; result uuid; used bigint;
begin
 select * into r from crow_private.market_orders where id=rid and buyer=u for update;
 if not found or r.status not in ('paid','partially_refunded','reconciliation') then raise exception 'Refund denied' using errcode='42501'; end if;
 select coalesce(sum(f.amount),0) into used from crow_private.market_refunds f where f.order_id=rid and f.status in ('requested','processing','confirmed');
 if amount<=0 or used+amount>r.amount then raise exception 'Refund exceeds captured amount'; end if;
 insert into crow_private.market_refunds(order_id,requested_by,amount,reason,request_key) values(rid,u,amount,reason,key) returning id into result;
 return result;
end $$;
-- Administrative operations only record simulated refunds. Provider confirmation is required for future gateways.
-- Internal atomic reversal. Call only after simulation or verified provider confirmation.
create function crow_private.market_confirm_refund(fid uuid) returns void
language plpgsql security definer set search_path='' as $$
declare f crow_private.market_refunds; r crow_private.market_orders; prior bigint; total bigint; commission_delta bigint;
begin
 select * into strict f from crow_private.market_refunds where id=fid;
 select * into strict r from crow_private.market_orders where id=f.order_id for update;
 select * into strict f from crow_private.market_refunds where id=fid for update;
 if f.status='confirmed' then return; end if;
 if f.status not in ('requested','processing') or r.status not in ('paid','partially_refunded','reconciliation')
 then raise exception 'Refund unavailable'; end if;
 select coalesce(sum(amount),0) into prior from crow_private.market_refunds where order_id=r.id and status='confirmed';
 total:=prior+f.amount;
 if total>r.amount then raise exception 'Refund exceeds captured amount'; end if;
 commission_delta:=round(total::numeric*r.commission/r.amount)-round(prior::numeric*r.commission/r.amount);
 update crow_private.market_refunds set status='confirmed' where id=fid;
 update crow_private.market_orders set status=case when total=r.amount then 'refunded'
  when r.status='reconciliation' then 'reconciliation' else 'partially_refunded' end where id=r.id;
 if total=r.amount then update crow_private.market_entitlements set active=false where order_id=r.id; end if;
 if r.status<>'reconciliation' then
  if f.amount-commission_delta>0 then insert into crow_private.market_ledger(order_id,reference,debit,credit,amount,environment)
   values(r.id,f.id::text||':seller','seller_payable','payment_clearing',f.amount-commission_delta,r.environment); end if;
  if commission_delta>0 then insert into crow_private.market_ledger(order_id,reference,debit,credit,amount,environment)
   values(r.id,f.id::text||':commission','platform_commission','payment_clearing',commission_delta,r.environment); end if;
 end if;
 insert into public.notifications(user_id,category,title,body,action_url)
 values(r.buyer,'market','Refund confirmed',r.title,'/market/library');
end $$;
create function public.crow_market_admin(action text,p jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); f crow_private.market_refunds; r crow_private.market_orders;
 total bigint; prior bigint; commission_delta bigint; result jsonb;
begin
 if not crow_private.market_admin(u) then raise exception 'Financial administration denied' using errcode='42501'; end if;
 if action='rate' then
  insert into crow_private.market_rates(category,bps,effective_at,created_by,reason)
  select p->>'category',(p->>'bps')::integer,(p->>'effectiveAt')::timestamptz,u,p->>'reason'
  where exists(select from crow_private.market_rates where category=p->>'category');
  if not found then raise exception 'Unknown category'; end if;
 elsif action='pricing' then
  update crow_private.market_pricing set low_paise=(p->>'lowPaise')::bigint,high_paise=(p->>'highPaise')::bigint
  where label=p->>'label';
  if not found then raise exception 'Unknown recommendation'; end if;
 elsif action='limits' then
  update crow_private.market_settings set min_paid_paise=(p->>'minPaise')::bigint,
   max_paid_paise=(p->>'maxPaise')::bigint where singleton;
 elsif action='fee_allocation' then
  if coalesce(p->>'processing','') not in ('platform','seller') or coalesce(p->>'tax','') not in ('platform','seller','review')
  then raise exception 'Invalid fee allocation'; end if;
  update crow_private.market_settings set fee_allocation=jsonb_build_object('processing',p->>'processing','tax',p->>'tax')
  where singleton;
 elsif action='policy' then
  if jsonb_typeof(p->'policy') is distinct from 'object' or
   not (p->'policy' ?& array['creatorCancellation','unfulfillable','duplicate','student24h','other']) or exists
   (select from jsonb_each_text(p->'policy') where value not in ('full','review','reschedule'))
  then raise exception 'Invalid policy'; end if;
  update crow_private.market_settings set refund_policy=p->'policy' where singleton;
 elsif action='moderate' then
  update crow_private.market_offers set status='suspended' where id=(p->>'id')::uuid and status<>'archived';
  if not found then raise exception 'Offer unavailable'; end if;
  update crow_private.market_reports set status='resolved' where offer_id=(p->>'id')::uuid;
 elsif action='resolve_dispute' then
  select * into strict r from crow_private.market_orders where id=(select order_id from crow_private.market_disputes where id=(p->>'id')::uuid) for update;
  if r.status<>'disputed' or length(coalesce(p->>'reason',''))=0 then raise exception 'Resolution required'; end if;
  update crow_private.market_orders set status=(select previous_status from crow_private.market_disputes where id=(p->>'id')::uuid) where id=r.id;
  update crow_private.market_disputes set status='resolved',resolution=left(p->>'reason',1000) where id=(p->>'id')::uuid and status='open';
 elsif action in ('reject_refund','confirm_simulated_refund') then
  select * into strict f from crow_private.market_refunds where id=(p->>'id')::uuid;
  select * into strict r from crow_private.market_orders where id=f.order_id for update;
  select * into strict f from crow_private.market_refunds where id=f.id for update;
  if f.status<>'requested' then raise exception 'Refund already reviewed'; end if;
  if action='reject_refund' then update crow_private.market_refunds set status='rejected' where id=f.id;
  else
   if not crow_private.market_enabled() or r.environment<>'simulation' or r.status not in ('paid','partially_refunded','reconciliation')
   then raise exception 'Provider confirmation required'; end if;
   perform crow_private.market_confirm_refund(f.id);
  end if;
 elsif action='read' then
  return jsonb_build_object('rates',coalesce((select jsonb_agg(to_jsonb(x)) from crow_private.market_rates x),'[]'),
   'orders',coalesce((select jsonb_agg(to_jsonb(x)-'request_key') from crow_private.market_orders x),'[]'),
   'refunds',coalesce((select jsonb_agg(to_jsonb(x)) from crow_private.market_refunds x),'[]'),
   'reports',coalesce((select jsonb_agg(to_jsonb(x)) from crow_private.market_reports x),'[]'),
   'disputes',coalesce((select jsonb_agg(to_jsonb(x)) from crow_private.market_disputes x),'[]'),
   'settlements',coalesce((select jsonb_agg(to_jsonb(x)) from crow_private.market_settlements x),'[]'),
   'pricing',coalesce((select jsonb_agg(to_jsonb(x)) from crow_private.market_pricing x),'[]'),
   'policy',(select refund_policy from crow_private.market_settings where singleton),
   'limits',(select jsonb_build_object('minPaise',min_paid_paise,'maxPaise',max_paid_paise) from crow_private.market_settings where singleton),
   'feeAllocation',(select fee_allocation from crow_private.market_settings where singleton),
   'audit',coalesce((select jsonb_agg(to_jsonb(x) order by created_at desc) from crow_private.market_audit x),'[]'),
   'simulation',crow_private.market_enabled(),'production',false);
 else raise exception 'Unknown operation'; end if;
 insert into crow_private.market_audit(actor,action,target,details) values(u,action,nullif(p->>'id','')::uuid,
  jsonb_build_object('reason',left(coalesce(p->>'reason',''),1000)));
 return jsonb_build_object('ok',true);
end $$;
create function public.crow_market_earnings() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 return jsonb_build_object('orders',coalesce((select jsonb_agg(to_jsonb(r)-'request_key') from crow_private.market_orders r
  where (r.institute_id is null and r.seller=u) or (r.institute_id is not null and crow_private.academy_admin(r.institute_id,u))),'[]'),
 'settlements',coalesce((select jsonb_agg(to_jsonb(s)) from crow_private.market_settlements s where
  (s.institute_id is null and s.seller=u) or (s.institute_id is not null and crow_private.academy_admin(s.institute_id,u))),'[]'),
 'ledger',coalesce((select jsonb_agg(to_jsonb(l)) from crow_private.market_ledger l join crow_private.market_orders r on r.id=l.order_id
  where (r.institute_id is null and r.seller=u) or (r.institute_id is not null and crow_private.academy_admin(r.institute_id,u))),'[]'));
end $$;
create function public.crow_market_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform crow_private.actor();
 return jsonb_build_object('simulation',(select simulation_enabled from crow_private.market_settings where singleton),
  'gatewayTest',(select gateway_test_enabled from crow_private.market_settings where singleton),'production',false,
  'pricing',coalesce((select jsonb_agg(to_jsonb(x) order by label) from crow_private.market_pricing x),'[]'));
end $$;
create function public.crow_market_content(offer uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); o crow_private.market_offers; begin
 select * into strict o from crow_private.market_offers where id=offer;
 if not crow_private.market_seller(o,u) and not crow_private.market_access(u,o.category,o.source_id)
 then raise exception 'Purchase required' using errcode='42501'; end if;
 return jsonb_build_object('category',o.category,'sourceId',o.source_id,'snapshot',o.content_snapshot,
  'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'startsAt',s.starts_at) order by s.starts_at)
   from public.learning_sessions s where s.id=any(o.included_sessions)),'[]'));
end $$;
create function public.crow_market_link(cat text,src uuid) returns uuid
language plpgsql stable security definer set search_path='' as $$
begin
 perform crow_private.actor();
 return (select id from crow_private.market_offers o where o.category=cat and o.source_id=src
  and o.status='published' and cat in ('session','course','assessment','test_series')
  and coalesce((crow_private.market_source(o)->>'valid')::boolean,false));
end $$;
create function public.crow_market_bookings(sid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); s public.learning_sessions; begin
 select * into strict s from public.learning_sessions where id=sid;
 if not crow_private.learning_teacher(s,u) and not
  (s.institute_id is not null and crow_private.academy_admin(s.institute_id,u))
 then raise exception 'Booking access denied' using errcode='42501'; end if;
 return jsonb_build_object('title',s.title,'startsAt',s.starts_at,'capacity',s.capacity,
  'orders',coalesce((select jsonb_agg(jsonb_build_object('student',p.full_name,'status',r.status,
   'amount',r.amount,'sellerShare',r.amount-r.commission,'environment',r.environment))
   from crow_private.market_orders r join public.profiles p on p.id=r.buyer
   where r.category='session' and r.source_id=sid),'[]'),
  'packages',coalesce((select jsonb_agg(jsonb_build_object('student',p.full_name,'status','package','orderId',e.order_id))
   from crow_private.market_consumption c join crow_private.market_entitlements e on e.order_id=c.order_id
   join public.profiles p on p.id=e.buyer where c.session_id=sid and not c.restored and e.active),'[]'),
  'freeBookings',coalesce((select jsonb_agg(jsonb_build_object('student',p.full_name,'status',b.status))
   from crow_private.learning_bookings b join public.profiles p on p.id=b.learner_id where b.session_id=sid),'[]'),
  'available',greatest(0,s.capacity-
   (select count(*) from crow_private.learning_bookings where session_id=sid and status='confirmed')-
   (select count(*) from crow_private.market_entitlements e join crow_private.market_orders r on r.id=e.order_id
     where r.category='session' and r.source_id=sid and e.active and e.valid_until>now())-
   (select count(*) from crow_private.market_consumption c join crow_private.market_entitlements e on e.order_id=c.order_id
     where c.session_id=sid and not c.restored and e.active and e.valid_until>now())-
   (select count(*) from crow_private.market_reservations r join crow_private.market_offers o on o.id=r.offer_id
     where o.category='session' and o.source_id=sid and not r.released and r.expires_at>now())));
end $$;
-- Edge-only signing broker. The caller must first validate the user's JWT.
create function public.crow_market_file(u uuid,offer uuid,preview boolean) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o crow_private.market_offers; d public.study_documents; begin
 if not exists(select from public.profiles p join auth.users a on a.id=p.id where p.id=u and p.account_status='active'
 and a.email_confirmed_at is not null and (a.banned_until is null or a.banned_until<=now()))
 then raise exception 'Account denied' using errcode='42501'; end if;
 select * into strict o from crow_private.market_offers where id=offer;
 if preview then
  if o.status<>'published' or o.preview_document is null or not coalesce((crow_private.market_source(o)->>'valid')::boolean,false)
   then raise exception 'Preview denied' using errcode='42501'; end if;
  select * into strict d from public.study_documents where id=o.preview_document;
 else
  if not crow_private.market_seller(o,u) and not crow_private.market_access(u,o.category,o.source_id)
  then raise exception 'File denied' using errcode='42501'; end if;
  if o.category not in ('pdf','formula','revision','question_bank','pyq') then raise exception 'Not a PDF'; end if;
  select * into strict d from public.study_documents where id=o.source_id;
 end if;
 return jsonb_build_object('path',d.object_key,'download',not preview and o.access_policy='download');
end $$;
-- Only the trusted test gateway broker can bind or confirm provider records.
create function public.crow_market_gateway_info(u uuid,rid uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r crow_private.market_orders; begin
 select * into strict r from crow_private.market_orders where id=rid and buyer=u and environment='razorpay_test';
 if not (select gateway_test_enabled from crow_private.market_settings where singleton) then
  raise exception 'Gateway disabled' using errcode='42501'; end if;
 return jsonb_build_object('id',r.id,'amount',r.amount,'currency',r.currency,'status',r.status,
  'providerOrder',(select provider_order from crow_private.market_gateway_orders where order_id=rid));
end $$;
create function public.crow_market_gateway_bind(u uuid,rid uuid,provider_order text) returns text
language plpgsql security definer set search_path='' as $$
declare r crow_private.market_orders; result text; begin
 if provider_order !~ '^order_[A-Za-z0-9]+$' or not
  (select gateway_test_enabled from crow_private.market_settings where singleton) then raise exception 'Gateway denied'; end if;
 select * into strict r from crow_private.market_orders where id=rid and buyer=u and environment='razorpay_test' for update;
 if r.status<>'payment_pending' or r.expires_at<=now() then raise exception 'Order expired'; end if;
 insert into crow_private.market_gateway_orders values(rid,provider_order) on conflict(order_id) do nothing;
 select g.provider_order into strict result from crow_private.market_gateway_orders g where g.order_id=rid;
 return result;
end $$;
create function public.crow_market_gateway_capture(provider_order text,payment text,amount bigint,currency text) returns text
language plpgsql security definer set search_path='' as $$
declare rid uuid; r crow_private.market_orders; a crow_private.market_attempts; ok boolean; begin
 if payment !~ '^pay_[A-Za-z0-9]+$' or not
  (select gateway_test_enabled from crow_private.market_settings where singleton) then raise exception 'Gateway denied'; end if;
 select g.order_id into strict rid from crow_private.market_gateway_orders g where g.provider_order=crow_market_gateway_capture.provider_order;
 select * into strict r from crow_private.market_orders where id=rid for update;
 if r.environment<>'razorpay_test' or r.amount<>amount or r.currency<>currency then raise exception 'Payment mismatch'; end if;
 select * into a from crow_private.market_attempts where event_key='razorpay:'||payment;
 if found then
  if a.order_id<>rid then raise exception 'Payment replay conflict'; end if;
  return r.status;
 end if;
 if r.status not in ('payment_pending','cancelled','expired') then raise exception 'Order cannot be captured'; end if;
 insert into crow_private.market_attempts(order_id,provider,event_key,outcome)
 values(rid,'razorpay_test','razorpay:'||payment,'captured');
 if r.status in ('cancelled','expired') then
  update crow_private.market_orders set status='reconciliation' where id=rid;
  update crow_private.market_reservations set released=true where order_id=rid;
  return 'reconciliation';
 end if;
 ok:=crow_private.market_fulfill(rid);
 return case when ok then 'paid' else 'reconciliation' end;
end $$;
create function public.crow_market_gateway_refund_info(u uuid,fid uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare f crow_private.market_refunds; r crow_private.market_orders; pay text; begin
 perform crow_private.live_actor(u);
 if not crow_private.market_admin(u) or not (select gateway_test_enabled from crow_private.market_settings where singleton)
 then raise exception 'Refund denied' using errcode='42501'; end if;
 select * into strict f from crow_private.market_refunds where id=fid;
 select * into strict r from crow_private.market_orders where id=f.order_id for update;
 select * into strict f from crow_private.market_refunds where id=fid for update;
 if r.environment<>'razorpay_test' or f.status not in ('requested','processing','confirmed') then raise exception 'Refund unavailable'; end if;
 select substring(event_key from 10) into strict pay from crow_private.market_attempts
 where order_id=r.id and provider='razorpay_test' and outcome='captured';
 if f.status='requested' then update crow_private.market_refunds set status='processing' where id=fid; end if;
 return jsonb_build_object('payment',pay,'amount',f.amount,'status',f.status,
  'providerRefund',(select provider_refund from crow_private.market_gateway_refunds where refund_id=fid));
end $$;
create function public.crow_market_gateway_refund_bind(fid uuid,provider_refund text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if provider_refund !~ '^rfnd_[A-Za-z0-9]+$' or not (select gateway_test_enabled from crow_private.market_settings where singleton)
 or not exists(select from crow_private.market_refunds where id=fid and status in ('processing','confirmed'))
 then raise exception 'Refund denied'; end if;
 insert into crow_private.market_gateway_refunds values(fid,provider_refund) on conflict(refund_id) do nothing;
 if not exists(select from crow_private.market_gateway_refunds where refund_id=fid and market_gateway_refunds.provider_refund=crow_market_gateway_refund_bind.provider_refund)
 then raise exception 'Refund binding conflict'; end if;
end $$;
create function public.crow_market_gateway_refund_confirm(provider_refund text,payment text,amount bigint,currency text) returns void
language plpgsql security definer set search_path='' as $$
declare fid uuid; begin
 if currency<>'INR' or not (select gateway_test_enabled from crow_private.market_settings where singleton) then raise exception 'Refund denied'; end if;
 select f.id into strict fid from crow_private.market_gateway_refunds g join crow_private.market_refunds f on f.id=g.refund_id
 join crow_private.market_orders r on r.id=f.order_id join crow_private.market_attempts a on a.order_id=r.id
 where g.provider_refund=crow_market_gateway_refund_confirm.provider_refund and f.amount=crow_market_gateway_refund_confirm.amount
 and r.environment='razorpay_test' and a.event_key='razorpay:'||payment;
 perform crow_private.market_confirm_refund(fid);
end $$;
create function public.crow_market_offer(p jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); i uuid:=nullif(p->>'instituteId','')::uuid; o crow_private.market_offers;
begin
 if not (exists(select from public.user_roles where user_id=u and role_code='individual_creator')
   or (i is not null and crow_private.academy_admin(i,u))) then
   raise exception 'Seller authorization required' using errcode='42501'; end if;
 if i is not null and not crow_private.academy_admin(i,u) then raise exception 'Institute denied' using errcode='42501'; end if;
 if coalesce((p->>'rights')::boolean,false) is false then raise exception 'Distribution rights required'; end if;
 if p->>'id' is not null then
   select * into o from crow_private.market_offers where id=(p->>'id')::uuid for update;
   if not found or not crow_private.market_seller(o,u) then raise exception 'Offer denied' using errcode='42501'; end if;
   if p->>'status' not in ('published','unpublished','archived') or o.status='suspended' or o.status='archived'
    then raise exception 'Invalid transition'; end if;
   if p->>'status'='published' and not coalesce((crow_private.market_source(o)->>'valid')::boolean,false)
    then raise exception 'Source unavailable'; end if;
  update crow_private.market_offers set status=p->>'status',
   content_snapshot=case when p->>'status'='published' and o.category in ('roadmap','timetable') then
    jsonb_build_object('steps',coalesce((select jsonb_agg(jsonb_build_object('title',coalesce(t.title,st.title,'Planned item'))
      order by i.sort_order) from public.roadmap_items i left join public.canonical_topics t on t.id=i.topic_id
      left join public.syllabus_items si on si.id=i.syllabus_item_id
      left join public.canonical_topics st on st.id=si.topic_id where i.roadmap_id=o.source_id),'[]'::jsonb))
    else content_snapshot end where id=o.id;
   return o.id;
 end if;
 insert into crow_private.market_offers(seller_id,institute_id,category,source_id,preview_document,title,description,
 exam,subject,topic,language,difficulty,objectives,price_paise,access_policy,cover_style,rights_attested,included_sessions,validity_days)
 values(u,i,p->>'category',(p->>'sourceId')::uuid,nullif(p->>'previewDocument','')::uuid,trim(p->>'title'),
 trim(p->>'description'),p->>'exam',p->>'subject',trim(p->>'topic'),p->>'language',p->>'difficulty',
 trim(p->>'objectives'),(p->>'pricePaise')::bigint,p->>'accessPolicy',coalesce(p->>'coverStyle','book'),true,
 coalesce(array(select value::uuid from jsonb_array_elements_text(coalesce(p->'includedSessions','[]'))),'{}'),
 coalesce((p->>'validityDays')::integer,30)) returning * into o;
 if not coalesce((crow_private.market_source(o)->>'valid')::boolean,false) or
 (o.preview_document=o.source_id and o.category in ('pdf','formula','revision','question_bank','pyq')) or
 (o.preview_document is not null and not exists(select from public.study_documents where id=o.preview_document and user_id=u))
 then raise exception 'Source or preview ownership invalid' using errcode='42501'; end if;
 return o.id;
end $$;
create function public.crow_market_catalog(p_mine boolean default false) returns setof jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); begin
 return query select (to_jsonb(o)-'source_id'-'preview_document'-'included_sessions'-'content_snapshot') ||
 jsonb_build_object('price_paise',crow_private.market_source(o)->'price','has_preview',o.preview_document is not null,
 'seller_handle',cp.display_handle,'purchased',crow_private.market_access(u,o.category,o.source_id),
 'rating',(select avg(r.rating) from crow_private.market_reviews r join crow_private.market_entitlements e on e.order_id=r.order_id where e.offer_id=o.id),
 'review_count',(select count(*) from crow_private.market_reviews r join crow_private.market_entitlements e on e.order_id=r.order_id where e.offer_id=o.id))
 from crow_private.market_offers o left join public.creator_profiles cp on cp.user_id=o.seller_id
 where case when p_mine then crow_private.market_seller(o,u)
 else o.status='published' and coalesce((crow_private.market_source(o)->>'valid')::boolean,false) end
 order by o.created_at desc;
end $$;

create function public.crow_market_consume(rid uuid,sid uuid,restore boolean default false) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); e crow_private.market_entitlements; o crow_private.market_offers;
 s public.learning_sessions; occupied bigint;
begin
 select * into strict e from crow_private.market_entitlements where order_id=rid and buyer=u for update;
 select * into strict o from crow_private.market_offers where id=e.offer_id;
 if o.category not in ('package','mentorship') or not sid=any(o.included_sessions) then
  raise exception 'Session not included' using errcode='42501'; end if;
 select * into strict s from public.learning_sessions where id=sid for update;
 if s.starts_at<=now() or s.status<>'open' then raise exception 'Session unavailable'; end if;
 if restore then
  update crow_private.market_consumption set restored=true where order_id=rid and session_id=sid and not restored;
  if not found then raise exception 'Reservation unavailable'; end if;
  update crow_private.market_entitlements set remaining=remaining+1 where order_id=rid;
  return;
 end if;
 if not e.active or e.valid_until<=now() or e.remaining<=0 or
  not crow_private.market_access(u,o.category,o.source_id) then raise exception 'Entitlement unavailable'; end if;
 if exists(select from crow_private.market_consumption where order_id=rid and session_id=sid and not restored)
 or exists(select from crow_private.learning_bookings where session_id=sid and learner_id=u and status='confirmed')
 or crow_private.market_access(u,'session',sid) then raise exception 'Session already reserved'; end if;
 select (select count(*) from crow_private.learning_bookings where session_id=sid and status='confirmed')
  +(select count(*) from crow_private.market_entitlements x join crow_private.market_orders z on z.id=x.order_id
    where z.category='session' and z.source_id=sid and x.active and x.valid_until>now() and z.status in ('paid','partially_refunded'))
  +(select count(*) from crow_private.market_reservations r join crow_private.market_offers f on f.id=r.offer_id
    where f.category='session' and f.source_id=sid and not r.released and r.expires_at>now())
  +(select count(*) from crow_private.market_consumption c join crow_private.market_entitlements x on x.order_id=c.order_id
    where c.session_id=sid and not c.restored and x.active and x.valid_until>now()) into occupied;
 if occupied>=s.capacity then raise exception 'Session full'; end if;
 insert into crow_private.market_consumption(order_id,session_id) values(rid,sid)
 on conflict(order_id,session_id) do update set restored=false where crow_private.market_consumption.restored;
 update crow_private.market_entitlements set remaining=remaining-1 where order_id=rid;
end $$;
create function crow_private.market_package_access(u uuid,sid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from crow_private.market_consumption c join crow_private.market_entitlements e on e.order_id=c.order_id
 join crow_private.market_orders r on r.id=e.order_id where c.session_id=sid and not c.restored
 and e.buyer=u and e.active and e.valid_until>now() and crow_private.market_access(u,r.category,r.source_id))
$$;
-- Preserve the existing classroom and academy authorization paths.
create or replace function crow_private.class_access(s public.learning_sessions,uid uuid) returns text
language plpgsql stable security definer set search_path='' as $$
begin
 perform crow_private.live_actor(uid);
 if crow_private.learning_teacher(s,uid) then return 'teacher'; end if;
 if exists(select from crow_private.class_members m where m.session_id=s.id and m.user_id=uid and m.removed)
 then raise exception 'Classroom access denied' using errcode='42501'; end if;
 if s.status='open' and s.classroom_state<>'ended' then
  if s.institute_id is not null then
   if exists(select from crow_private.academy_classes ac join crow_private.academy_batches b on b.id=ac.batch_id
    where ac.session_id=s.id and crow_private.academy_enrolled(b.course_id,uid,b.id)) then return 'student'; end if;
  elsif exists(select from crow_private.learning_bookings b where b.session_id=s.id and b.learner_id=uid and b.status='confirmed')
   or crow_private.market_access(uid,'session',s.id) or crow_private.market_package_access(uid,s.id) then return 'student';
  end if;
 end if;
 raise exception 'Classroom access denied' using errcode='42501';
end $$;
create or replace function crow_private.academy_enrolled(c uuid,u uuid,b uuid default null) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select from crow_private.academy_batches x join crow_private.academy_courses t on t.id=x.course_id
 where x.course_id=c and (b is null or x.id=b) and t.status='published'
 and exists(select from public.institutes i where i.id=t.institute_id and i.verification_status='verified')
 and (exists(select from crow_private.academy_enrolments e where e.batch_id=x.id and e.student_id=u
      and e.status='confirmed' and e.valid_until>=(now() at time zone 'Asia/Kolkata')::date)
      or crow_private.market_access(u,'course',x.id)))
$$;
-- Paid assessments cannot be started through the existing assessment endpoint without entitlement.
create or replace function public.crow_attempt_start(p_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); t crow_private.assessments; a crow_private.assessment_attempts; result uuid;
begin
 select * into t from crow_private.assessments where id=p_id for update;
 if not found or t.status<>'published' or (t.opens_at is not null and now()<t.opens_at)
 or (t.closes_at is not null and now()>=t.closes_at) then raise exception 'Assessment unavailable' using errcode='42501'; end if;
 if t.owner_id<>u and exists(select from crow_private.market_offers where source_id=p_id and category in ('assessment','test_series')
   and price_paise>0) and not (crow_private.market_access(u,'assessment',p_id) or crow_private.market_access(u,'test_series',p_id))
 then raise exception 'Purchase required' using errcode='42501'; end if;
 if t.session_id is not null then
  if crow_private.class_access((select s from public.learning_sessions s where s.id=t.session_id),u) is null
  then raise exception 'Class access required' using errcode='42501'; end if;
 end if;
 select * into a from crow_private.assessment_attempts where assessment_id=p_id and learner_id=u and submitted_at is null;
 if found then
  if now()<a.expires_at then return a.id; end if;
  perform crow_private.score_attempt(a.id);
 end if;
 if (select count(*) from crow_private.assessment_attempts where assessment_id=p_id and learner_id=u)>=t.attempt_limit
 then raise exception 'Attempt limit reached'; end if;
 insert into crow_private.assessment_attempts(assessment_id,learner_id,expires_at,question_order)
 values(p_id,u,least(now()+make_interval(mins=>t.duration_minutes),coalesce(t.closes_at,'infinity'::timestamptz)),
 (select array_agg(i.question_id order by case when t.random_order then random() else i.position::double precision end)
 from crow_private.assessment_items i where i.assessment_id=p_id)) returning id into result;
 return result;
end $$;
-- No table access is granted to browser roles. Explicit RPC grants only.
revoke all on function crow_private.market_immutable(),crow_private.market_admin(uuid),
 crow_private.market_seller(crow_private.market_offers,uuid),crow_private.market_source(crow_private.market_offers),
 crow_private.market_order_guard(),crow_private.market_enabled(),crow_private.market_access(uuid,text,uuid),
 crow_private.market_capacity(crow_private.market_offers,uuid),crow_private.market_fulfill(uuid),
 crow_private.market_package_access(uuid,uuid),crow_private.market_confirm_refund(uuid) from public,anon,authenticated;
revoke all on function public.crow_market_offer(jsonb),public.crow_market_catalog(boolean),
 public.crow_market_order(uuid,uuid,text),public.crow_market_simulate(uuid,text,uuid),public.crow_market_cancel(uuid),
 public.crow_market_history(),public.crow_market_review(uuid,integer,text),public.crow_market_report(uuid,text),
 public.crow_market_dispute(uuid,text),
 public.crow_market_refund_request(uuid,bigint,text,uuid),public.crow_market_admin(text,jsonb),
 public.crow_market_earnings(),public.crow_market_status(),public.crow_market_content(uuid),public.crow_market_link(text,uuid),public.crow_market_bookings(uuid),
 public.crow_market_consume(uuid,uuid,boolean),public.crow_market_file(uuid,uuid,boolean),
 public.crow_market_gateway_info(uuid,uuid),public.crow_market_gateway_bind(uuid,uuid,text),
 public.crow_market_gateway_capture(text,text,bigint,text),public.crow_market_gateway_refund_info(uuid,uuid),
 public.crow_market_gateway_refund_bind(uuid,text),public.crow_market_gateway_refund_confirm(text,text,bigint,text)
 from public,anon,authenticated;
grant execute on function public.crow_market_offer(jsonb),public.crow_market_catalog(boolean),
 public.crow_market_order(uuid,uuid,text),public.crow_market_simulate(uuid,text,uuid),public.crow_market_cancel(uuid),
 public.crow_market_history(),public.crow_market_review(uuid,integer,text),public.crow_market_report(uuid,text),
 public.crow_market_dispute(uuid,text),
 public.crow_market_refund_request(uuid,bigint,text,uuid),public.crow_market_admin(text,jsonb),
 public.crow_market_earnings(),public.crow_market_status(),public.crow_market_content(uuid),public.crow_market_link(text,uuid),public.crow_market_bookings(uuid),
 public.crow_market_consume(uuid,uuid,boolean) to authenticated;
grant execute on function public.crow_market_file(uuid,uuid,boolean) to service_role;
grant execute on function public.crow_market_gateway_info(uuid,uuid),public.crow_market_gateway_bind(uuid,uuid,text),
 public.crow_market_gateway_capture(text,text,bigint,text),public.crow_market_gateway_refund_info(uuid,uuid),
 public.crow_market_gateway_refund_bind(uuid,text),public.crow_market_gateway_refund_confirm(text,text,bigint,text) to service_role;
commit;
