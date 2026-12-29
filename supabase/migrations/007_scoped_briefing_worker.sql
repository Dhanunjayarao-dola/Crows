-- Job-scoped capabilities for the trusted briefing broker. Review and rehearse
-- before applying. No client role can issue, inspect or redeem capabilities.
begin;
create table crow_private.briefing_worker_grants (
  job_id uuid primary key references public.daily_briefings(id),
  token_hash bytea not null unique,
  lease_id uuid not null unique,
  expires_at timestamptz not null,
  state text not null check(state in ('issued','active','finished','failed','revoked')),
  source_used boolean not null default false,
  created_at timestamptz not null default now()
);
alter table crow_private.briefing_worker_grants enable row level security;
revoke all on crow_private.briefing_worker_grants from public,anon,authenticated;

-- Only a trusted operator may issue a capability. The clear token is returned
-- once; only its hash is stored. Lock order is always job, then grant.
create function public.crow_worker_issue(job uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.daily_briefings; t text; l uuid:=gen_random_uuid(); e timestamptz:=now()+interval '8 minutes';
begin
  select * into b from public.daily_briefings where id=job for update;
  if not found or b.status<>'processing' or not b.upload_ready or b.upload_key is null
    or b.storage_provider<>'supabase' or (b.lease_until is not null and b.lease_until>now())
    or not exists(select from public.profiles p join public.user_roles r on r.user_id=p.id
      join public.creator_profiles c on c.user_id=p.id
      where p.id=b.creator_id and p.account_status='active' and r.role_code='individual_creator')
  then raise exception 'Job unavailable' using errcode='42501'; end if;
  t:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  update public.daily_briefings set lease_token=l,lease_until=e where id=job;
  insert into crow_private.briefing_worker_grants(job_id,token_hash,lease_id,expires_at,state)
    values(job,sha256(convert_to(t,'UTF8')),l,e,'issued')
    on conflict(job_id) do update set token_hash=excluded.token_hash,lease_id=excluded.lease_id,
      expires_at=excluded.expires_at,state='issued',source_used=false,created_at=now();
  return jsonb_build_object('token',t,'expires_at',e);
end $$;

-- Broker-only authorization. No caller-supplied storage paths are accepted.
create function public.crow_worker_authorize(job uuid, token text, action text, asset text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.daily_briefings; g crow_private.briefing_worker_grants; suffix text;
begin
  if token is null or token !~ '^[0-9a-f]{64}$' then raise exception 'Denied' using errcode='42501'; end if;
  select * into b from public.daily_briefings where id=job for update;
  if not found then raise exception 'Denied' using errcode='42501'; end if;
  select * into g from crow_private.briefing_worker_grants where job_id=job for update;
  if not found or encode(g.token_hash,'hex')<>token or g.expires_at<=now()
    or b.status<>'processing' or not b.upload_ready or b.lease_token is distinct from g.lease_id
    or b.lease_until is null or b.lease_until<=now()
    or not exists(select from public.profiles p join public.user_roles r on r.user_id=p.id
      join public.creator_profiles c on c.user_id=p.id where p.id=b.creator_id
      and p.account_status='active' and r.role_code='individual_creator')
  then raise exception 'Denied' using errcode='42501'; end if;
  if action='start' and g.state='issued' then
    update crow_private.briefing_worker_grants set state='active' where job_id=job;
    return jsonb_build_object('captions',b.captions_text);
  end if;
  if g.state<>'active' then raise exception 'Denied' using errcode='42501'; end if;
  if action='source' and not g.source_used then
    update crow_private.briefing_worker_grants set source_used=true where job_id=job;
    return jsonb_build_object('key',b.upload_key);
  end if;
  if action='upload' and g.source_used then
    suffix:=case asset when 'video' then 'video.mp4' when 'poster' then 'poster.jpg'
      when 'captions' then 'captions.vtt' end;
    if suffix is null or (asset='captions' and b.captions_text is null) then
      raise exception 'Denied' using errcode='42501'; end if;
    return jsonb_build_object('key','processed/'||job||'/'||g.lease_id||'/'||suffix);
  end if;
  raise exception 'Denied' using errcode='42501';
end $$;

create function public.crow_worker_finish(job uuid, token text, seconds integer, success boolean, captions boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare b public.daily_briefings; g crow_private.briefing_worker_grants; prefix text; m jsonb;
begin
  if token is null or token !~ '^[0-9a-f]{64}$' then raise exception 'Denied' using errcode='42501'; end if;
  select * into b from public.daily_briefings where id=job for update;
  if not found then raise exception 'Denied' using errcode='42501'; end if;
  select * into g from crow_private.briefing_worker_grants where job_id=job for update;
  if not found or encode(g.token_hash,'hex')<>token or g.state<>'active'
    or g.expires_at<=now() or b.status<>'processing' or not b.upload_ready
    or b.lease_token is distinct from g.lease_id or b.lease_until is null or b.lease_until<=now()
    or not exists(select from public.profiles p join public.user_roles r on r.user_id=p.id
      join public.creator_profiles c on c.user_id=p.id where p.id=b.creator_id
      and p.account_status='active' and r.role_code='individual_creator')
  then raise exception 'Denied' using errcode='42501'; end if;
  prefix:='processed/'||job||'/'||g.lease_id;
  if success then
    if not g.source_used then raise exception 'Source not authorized' using errcode='42501'; end if;
    if seconds is null or seconds not between 1 and 120 then raise exception 'Invalid duration'; end if;
    if not exists(select from storage.objects where bucket_id='crow-briefings'
      and name=prefix||'/video.mp4' and metadata->>'mimetype'='video/mp4'
      and case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint between 1 and 41943040 else false end)
      or not exists(select from storage.objects where bucket_id='crow-briefings'
      and name=prefix||'/poster.jpg' and metadata->>'mimetype'='image/jpeg'
      and case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint between 1 and 4194304 else false end)
      or (coalesce(captions,false) and (b.captions_text is null or not exists(
        select from storage.objects where bucket_id='crow-briefings' and name=prefix||'/captions.vtt'
          and metadata->>'mimetype'='text/vtt')))
    then raise exception 'Outputs unavailable'; end if;
    update public.daily_briefings set status='ready',duration_seconds=seconds,media_key=prefix||'/video.mp4',
      thumbnail_key=prefix||'/poster.jpg',captions_key=case when captions then prefix||'/captions.vtt' end,
      lease_token=null,lease_until=null,updated_at=now() where id=job;
    update crow_private.briefing_worker_grants set state='finished' where job_id=job;
  else
    update public.daily_briefings set lease_token=null,lease_until=null,updated_at=now() where id=job;
    update crow_private.briefing_worker_grants set state='failed' where job_id=job;
  end if;
  return true;
end $$;

create function public.crow_worker_revoke(job uuid)
returns void language plpgsql security definer set search_path='' as $$
declare g crow_private.briefing_worker_grants;
begin
  perform 1 from public.daily_briefings where id=job for update;
  select * into g from crow_private.briefing_worker_grants where job_id=job for update;
  if not found then return; end if;
  update crow_private.briefing_worker_grants set state='revoked' where job_id=job;
  update public.daily_briefings set lease_token=null,lease_until=null where id=job
    and status='processing' and lease_token=g.lease_id;
end $$;
revoke all on function public.crow_worker_issue(uuid),public.crow_worker_authorize(uuid,text,text,text),
  public.crow_worker_finish(uuid,text,integer,boolean,boolean),public.crow_worker_revoke(uuid)
  from public,anon,authenticated;
grant execute on function public.crow_worker_issue(uuid),public.crow_worker_authorize(uuid,text,text,text),
  public.crow_worker_finish(uuid,text,integer,boolean,boolean),public.crow_worker_revoke(uuid) to service_role;
commit;
