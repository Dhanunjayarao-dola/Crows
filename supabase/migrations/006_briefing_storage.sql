-- Private Supabase Storage and server-enforced video budgets. Apply after 005.
begin;
do $$ begin
  if exists(select from storage.buckets where id='crow-briefings') then
    raise exception 'Briefing bucket already exists; review before applying 006';
  end if;
  if exists(select from public.daily_briefings where upload_key is not null or media_key is not null) then
    raise exception 'Existing media requires explicit provider reconciliation';
  end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('crow-briefings','crow-briefings',false,104857600,
  array['video/mp4','video/webm','video/quicktime','image/jpeg','text/vtt']);
-- Signed URLs and the trusted worker are the only access paths.
create policy crow_briefing_storage_guard on storage.objects as restrictive for all to public
  using (bucket_id <> 'crow-briefings') with check (bucket_id <> 'crow-briefings');

alter table public.daily_briefings add column storage_provider text not null default 'supabase'
  check (storage_provider in ('supabase','r2'));
create table crow_private.briefing_limits (
  singleton boolean primary key default true check(singleton),
  max_upload_bytes bigint not null check(max_upload_bytes between 1 and 104857600),
  creator_budget_bytes bigint not null check(creator_budget_bytes>0),
  total_budget_bytes bigint not null check(total_budget_bytes>0),
  output_reserve_bytes bigint not null check(output_reserve_bytes>=0),
  uploads_per_hour integer not null check(uploads_per_hour>0),
  playback_per_minute integer not null check(playback_per_minute>0)
);
-- Conservative initial application budgets, shared with other buckets at the billing layer.
insert into crow_private.briefing_limits values(true,104857600,310000000,700000000,48000000,5,60);
create table crow_private.briefing_reservations (
  object_key text primary key, creator_id uuid not null references public.profiles(id),
  briefing_id uuid not null references public.daily_briefings(id),
  expected_bytes bigint not null check(expected_bytes>0),
  reserved_bytes bigint not null check(reserved_bytes>=expected_bytes),
  content_type text not null check(content_type in ('video/mp4','video/webm','video/quicktime')),
  created_at timestamptz not null default now(), completed boolean not null default false
);
create index briefing_reservations_creator_idx on crow_private.briefing_reservations(creator_id,created_at);
create table crow_private.briefing_playback_limits (
  actor_id uuid primary key references public.profiles(id),
  window_start timestamptz not null, requests integer not null check(requests>0)
);
alter table crow_private.briefing_limits enable row level security;
alter table crow_private.briefing_reservations enable row level security;
alter table crow_private.briefing_playback_limits enable row level security;
revoke all on crow_private.briefing_limits,crow_private.briefing_reservations,
  crow_private.briefing_playback_limits from public,anon,authenticated;

create function public.crow_briefing_reserve(item_id uuid, byte_size bigint, content_type text)
returns text language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); l crow_private.briefing_limits; k text; n bigint;
begin
  -- Serialize reservations across creators so the global budget cannot race.
  perform pg_advisory_xact_lock(705003006);
  select * into strict l from crow_private.briefing_limits where singleton;
  if byte_size is null or byte_size not between 1 and l.max_upload_bytes
    or content_type is null or content_type not in ('video/mp4','video/webm','video/quicktime') then
    raise exception 'Invalid upload' using errcode='22023'; end if;
  if (select count(*) from crow_private.briefing_reservations r
      where r.creator_id=u and r.created_at>now()-interval '1 hour')>=l.uploads_per_hour then
    raise exception 'Upload rate limit reached' using errcode='P0001'; end if;
  -- Signed upload URLs do not bind the declared size. Reserve the bucket's
  -- hard maximum for each issued capability, even for a small declared file.
  n:=104857600+l.output_reserve_bytes;
  if coalesce((select sum(reserved_bytes) from crow_private.briefing_reservations where creator_id=u),0)+n>l.creator_budget_bytes
    or coalesce((select sum(reserved_bytes) from crow_private.briefing_reservations),0)+n>l.total_budget_bytes
    or coalesce((select sum(case when metadata->>'size' ~ '^[0-9]+$'
      then (metadata->>'size')::bigint else 0 end) from storage.objects where bucket_id='crow-briefings'),0)+n>l.total_budget_bytes then
    raise exception 'Video storage budget reached' using errcode='P0001'; end if;
  k:=public.crow_briefing_upload(item_id);
  insert into crow_private.briefing_reservations(object_key,creator_id,briefing_id,expected_bytes,reserved_bytes,content_type)
    values(k,u,item_id,byte_size,n,content_type);
  return k;
end $$;

create function public.crow_briefing_complete(item_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.briefing_creator(); r crow_private.briefing_reservations; m jsonb;
begin
  select x.* into r from crow_private.briefing_reservations x join public.daily_briefings b
    on b.upload_key=x.object_key where b.id=item_id and b.creator_id=u and b.status='processing'
      and x.creator_id=u for update of x;
  if not found then raise exception 'Upload unavailable' using errcode='42501'; end if;
  select metadata into m from storage.objects where bucket_id='crow-briefings' and name=r.object_key;
  if m is null or coalesce(m->>'size','') !~ '^[0-9]+$' then
    raise exception 'Upload not found' using errcode='22023'; end if;
  if (m->>'size')::bigint<>r.expected_bytes or coalesce(m->>'mimetype','')<>r.content_type then
    raise exception 'Upload metadata mismatch' using errcode='22023'; end if;
  perform public.crow_briefing_uploaded(item_id);
  update crow_private.briefing_reservations set completed=true where object_key=r.object_key;
end $$;

create function public.crow_briefing_ticket(item_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); result jsonb; provider text; lim integer; n integer;
begin
  result:=public.crow_briefing_media(item_id);
  select storage_provider into provider from public.daily_briefings where id=item_id;
  result:=result||jsonb_build_object('provider',provider);
  select playback_per_minute into strict lim from crow_private.briefing_limits where singleton;
  insert into crow_private.briefing_playback_limits as p(actor_id,window_start,requests)
    values(u,date_trunc('minute',now()),1)
    on conflict(actor_id) do update set
      window_start=excluded.window_start,
      requests=case when p.window_start=excluded.window_start then p.requests+1 else 1 end
    returning requests into n;
  if n>lim then raise exception 'Playback rate limit reached' using errcode='P0001'; end if;
  return result;
end $$;

-- Trusted monitoring only. Object bytes reflect Storage metadata, reservations include
-- output headroom and remain charged until an operator safely cleans up abandoned files.
create function public.crow_briefing_storage_usage() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'objects',(select count(*) from storage.objects where bucket_id='crow-briefings'),
    'object_bytes',(select coalesce(sum(case when metadata->>'size' ~ '^[0-9]+$'
      then (metadata->>'size')::bigint else 0 end),0) from storage.objects where bucket_id='crow-briefings'),
    'reserved_bytes',(select coalesce(sum(reserved_bytes),0) from crow_private.briefing_reservations),
    'pending',(select count(*) from crow_private.briefing_reservations where not completed),
    'budget_bytes',(select total_budget_bytes from crow_private.briefing_limits where singleton));
$$;
create or replace function public.crow_briefing_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb; begin
  update public.daily_briefings set lease_token=gen_random_uuid(),lease_until=now()+interval '10 minutes'
  where id=(select id from public.daily_briefings where status='processing' and upload_ready and upload_key is not null
    and (lease_until is null or lease_until<now()) order by created_at for update skip locked limit 1)
  returning jsonb_build_object('id',id,'upload_key',upload_key,'captions_text',captions_text,
    'lease_token',lease_token,'storage_provider',storage_provider) into result;
  return result;
end $$;
revoke all on function public.crow_briefing_upload(uuid),public.crow_briefing_uploaded(uuid),
  public.crow_briefing_media(uuid) from public,anon,authenticated;
revoke all on function public.crow_briefing_reserve(uuid,bigint,text),public.crow_briefing_complete(uuid),
  public.crow_briefing_ticket(uuid),public.crow_briefing_storage_usage() from public,anon,authenticated;
grant execute on function public.crow_briefing_reserve(uuid,bigint,text),public.crow_briefing_complete(uuid),
  public.crow_briefing_ticket(uuid) to authenticated;
grant execute on function public.crow_briefing_storage_usage() to service_role;
commit;
