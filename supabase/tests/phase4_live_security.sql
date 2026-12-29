-- Rollback-only claim tests for 009. Run after approved migration or inside a reviewed rehearsal.
-- Uses existing confirmed identities; does not create Auth users or call LiveKit.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$
declare host_id uuid; viewer_id uuid; room uuid; exam text; subject text; lang text; denied boolean;
begin
  if has_function_privilege('authenticated','public.crow_live_control(uuid,uuid,text,uuid)','execute') or
     has_function_privilege('anon','public.crow_live_event(text,bigint,uuid,text,uuid)','execute') then
    raise exception 'Privileged control exposed'; end if;
  select c.user_id into strict host_id from public.creator_profiles c join public.profiles p on p.id=c.user_id
    join auth.users u on u.id=p.id where p.account_status='active' and u.email_confirmed_at is not null limit 1;
  select p.id into strict viewer_id from public.profiles p join auth.users u on u.id=p.id
    where p.id<>host_id and p.account_status='active' and u.email_confirmed_at is not null limit 1;
  select slug into strict exam from public.exams limit 1;
  select slug into strict subject from public.subjects limit 1;
  select code into strict lang from public.languages limit 1;
  perform set_config('request.jwt.claim.sub',host_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',host_id,'role','authenticated')::text,true);
  room:=public.crow_live_create(jsonb_build_object('title','Temporary Phase 4 verification','exam',exam,'subject',subject,
    'topic','Test','language',lang,'mode','concept','chatEnabled',true));
  perform public.crow_live_control(host_id,room,'host_join');
  perform public.crow_live_event('test-host-'||room,1,room,'host_connected',host_id);
  perform public.crow_live_control(viewer_id,room,'viewer_join');
  perform public.crow_live_event('test-viewer-'||room,2,room,'viewer_connected',viewer_id);
  perform set_config('request.jwt.claim.sub',viewer_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',viewer_id,'role','authenticated')::text,true);
  perform public.crow_live_chat(room,'send','Temporary test message');
  denied:=false;
  begin perform public.crow_live_chat(room,'hide','',gen_random_uuid()); exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'Viewer moderation allowed'; end if;
  denied:=false;
  begin perform public.crow_live_control(viewer_id,room,'begin_end'); exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'Viewer ended room'; end if;
  perform public.crow_live_control(host_id,room,'remove',viewer_id);
  denied:=false;
  begin perform public.crow_live_control(viewer_id,room,'viewer_join'); exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'Removed viewer rejoined'; end if;
  denied:=false;
  begin perform public.crow_live_chat(room,'list'); exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'Removed viewer read chat'; end if;
  perform public.crow_live_control(host_id,room,'begin_end');
  perform public.crow_live_control(null,room,'finish_end');
  if exists(select from public.crow_live_list(room,false)) then raise exception 'Ended room discovered'; end if;
  raise notice 'Phase 4 claim-based security checks passed';
end $$;
rollback;
