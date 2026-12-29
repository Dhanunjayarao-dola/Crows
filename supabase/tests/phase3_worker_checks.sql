-- Included inside the rollback-only rehearsal, never execute separately.
do $$
declare creator uuid; j uuid:=gen_random_uuid(); other uuid:=gen_random_uuid();
  issued jsonb; h text; failed boolean;
begin
  if has_function_privilege('authenticated','public.crow_worker_issue(uuid)','execute')
    or has_function_privilege('anon','public.crow_worker_authorize(uuid,text,text,text)','execute')
    or has_function_privilege('authenticated','public.crow_worker_finish(uuid,text,integer,boolean,boolean)','execute')
    or has_table_privilege('authenticated','crow_private.briefing_worker_grants','select')
    or not has_function_privilege('service_role','public.crow_worker_issue(uuid)','execute')
  then raise exception 'Worker grants exposed'; end if;
  select p.id into creator from public.profiles p join public.user_roles r on r.user_id=p.id
    join public.creator_profiles c on c.user_id=p.id
    where p.account_status='active' and r.role_code='individual_creator' order by p.id limit 1;
  if creator is null then raise exception 'No eligible existing creator'; end if;
  insert into public.daily_briefings(id,creator_id,title,category,exam,subject,topic,language,status,
    upload_key,upload_ready,storage_provider)
  select x,creator,'Rollback worker rehearsal','concept',(select slug from public.exams order by slug limit 1),
    (select slug from public.subjects order by slug limit 1),'Rehearsal','en','processing',
    'incoming/'||creator||'/'||x||'/'||gen_random_uuid(),true,'supabase' from unnest(array[j,other]) x;
  issued:=public.crow_worker_issue(j);
  h:=encode(sha256(convert_to(issued->>'token','UTF8')),'hex');
  begin perform public.crow_worker_issue(j); raise exception 'Duplicate issue accepted';
    exception when insufficient_privilege then null; end;
  begin perform public.crow_worker_authorize(other,h,'start'); raise exception 'Cross-job accepted';
    exception when insufficient_privilege then null; end;
  begin perform public.crow_worker_authorize(j,repeat('0',64),'start'); raise exception 'Wrong token accepted';
    exception when insufficient_privilege then null; end;
  perform public.crow_worker_authorize(j,h,'start');
  begin perform public.crow_worker_authorize(j,h,'start'); raise exception 'Replay accepted';
    exception when insufficient_privilege then null; end;
  begin perform public.crow_worker_authorize(j,h,'upload','../../other'); raise exception 'Path accepted';
    exception when insufficient_privilege then null; end;
  perform public.crow_worker_authorize(j,h,'source');
  begin perform public.crow_worker_authorize(j,h,'source'); raise exception 'Source replay accepted';
    exception when insufficient_privilege then null; end;
  if (public.crow_worker_authorize(j,h,'upload','video')->>'key') not like
    'processed/'||j||'/%/video.mp4' then raise exception 'Unexpected output path'; end if;
  begin perform public.crow_worker_finish(j,h,120,true,false); raise exception 'Missing output accepted';
    exception when raise_exception then
      if sqlerrm<>'Outputs unavailable' then raise; end if;
    end;
  perform public.crow_worker_revoke(j);
  begin perform public.crow_worker_authorize(j,h,'source'); raise exception 'Revoked token accepted';
    exception when insufficient_privilege then null; end;
  issued:=public.crow_worker_issue(j);
  h:=encode(sha256(convert_to(issued->>'token','UTF8')),'hex');
  update crow_private.briefing_worker_grants set expires_at=now()-interval '1 second' where job_id=j;
  begin perform public.crow_worker_authorize(j,h,'start'); raise exception 'Expired token accepted';
    exception when insufficient_privilege then null; end;
  perform public.crow_worker_revoke(j);
  issued:=public.crow_worker_issue(j);
  h:=encode(sha256(convert_to(issued->>'token','UTF8')),'hex');
  perform public.crow_worker_authorize(j,h,'start');
  perform public.crow_worker_finish(j,h,0,false,false);
  begin perform public.crow_worker_finish(j,h,0,false,false); raise exception 'Finish replay accepted';
    exception when insufficient_privilege then null; end;
  if not exists(select from public.daily_briefings where id=j and status='processing' and lease_token is null)
    then raise exception 'Failure recovery mismatch'; end if;
  raise notice 'Worker capability and privilege assertions passed';
end $$;
