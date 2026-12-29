-- Prevent new playback tickets for removed briefings, including the owner.
-- Previously issued signed URLs remain valid until their expiry.
begin;
create or replace function public.crow_briefing_media(item_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare u uuid:=crow_private.actor(); result jsonb; begin
  select jsonb_build_object('media_key',b.media_key,'thumbnail_key',b.thumbnail_key,'captions_key',b.captions_key)
    into result from public.daily_briefings b join public.profiles p on p.id=b.creator_id
    where b.id=item_id and p.account_status='active' and b.status<>'removed'
      and (b.status='published' or b.creator_id=u);
  if result is null then raise exception 'Unavailable' using errcode='42501'; end if;
  return result;
end $$;
-- CREATE OR REPLACE preserves the existing function ACL.
commit;
