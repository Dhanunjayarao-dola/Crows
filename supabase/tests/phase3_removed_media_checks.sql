-- Run after applying 008. This file always rolls back its fixtures.
-- Uses only transaction-local fixtures and existing identities, never Auth inserts.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$
declare owner_id uuid; viewer_id uuid; removed_id uuid:=gen_random_uuid();
  ready_id uuid:=gen_random_uuid(); published_id uuid:=gen_random_uuid();
  exam_code text; subject_code text; lang_code text; denied boolean; n integer; ticket jsonb;
begin
  select c.user_id into strict owner_id from public.creator_profiles c
    join public.profiles p on p.id=c.user_id join auth.users u on u.id=p.id
    where p.account_status='active' and u.email_confirmed_at is not null limit 1;
  select p.id into strict viewer_id from public.profiles p join auth.users u on u.id=p.id
    where p.id<>owner_id and p.account_status='active' and u.email_confirmed_at is not null limit 1;
  select slug into strict exam_code from public.exams limit 1;
  select slug into strict subject_code from public.subjects limit 1;
  select code into strict lang_code from public.languages limit 1;
  insert into public.daily_briefings(id,creator_id,title,category,exam,subject,topic,language,
    status,media_key,thumbnail_key,duration_seconds,published_at)
  select v.id,owner_id,'Temporary media access check','concept',exam_code,subject_code,'Test',lang_code,
    v.status,'test/video.mp4','test/poster.jpg',10,case when v.status='published' then now() end
    from (values(removed_id,'removed'),(ready_id,'ready'),(published_id,'published')) v(id,status);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',owner_id,'role','authenticated')::text,true);
  ticket:=public.crow_briefing_ticket(ready_id);
  if ticket->>'media_key' is distinct from 'test/video.mp4' then
    raise exception 'Owner preview ticket unavailable'; end if;
  select count(*) into n from public.crow_briefings(item_id=>removed_id);
  if n<>0 then raise exception 'Removed item appeared in discovery'; end if;
  denied:=false;
  begin perform public.crow_briefing_ticket(removed_id);
  exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'Removed owner ticket unexpectedly allowed'; end if;
  perform set_config('request.jwt.claim.sub',viewer_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',viewer_id,'role','authenticated')::text,true);
  ticket:=public.crow_briefing_ticket(published_id);
  if ticket->>'media_key' is distinct from 'test/video.mp4' then
    raise exception 'Published playback ticket unavailable'; end if;
  select count(*) into n from public.crow_briefings(item_id=>published_id);
  if n<>1 then raise exception 'Published item missing from discovery'; end if;
  select count(*) into n from public.crow_briefings(item_id=>removed_id);
  if n<>0 then raise exception 'Removed item appeared to viewer'; end if;
  denied:=false;
  begin perform public.crow_briefing_media(ready_id);
  exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'Cross-account draft unexpectedly allowed'; end if;
  denied:=false;
  begin perform public.crow_briefing_media(removed_id);
  exception when insufficient_privilege then denied:=true; end;
  if not denied then raise exception 'Removed viewer media unexpectedly allowed'; end if;
  if has_function_privilege('anon','public.crow_briefing_ticket(uuid)','execute') then
    raise exception 'Anonymous ticket access unexpectedly allowed'; end if;
  raise notice 'Removed media, owner preview, published access, draft isolation and anonymous checks passed';
end $$;
rollback;
