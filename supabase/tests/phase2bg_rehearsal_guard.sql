do $$ begin
  if current_user <> 'postgres' or auth.uid() is not null then raise exception 'Clean postgres session required'; end if;
  if (select array_agg(version order by version) from supabase_migrations.schema_migrations)
    is distinct from array['001','002','003']::text[] then raise exception 'Unexpected migration history'; end if;
  if to_regclass('public.study_sessions') is not null or exists(select from storage.buckets where id='crow-study-pdfs')
    or exists(select from auth.users where id in ('7c440000-0000-4000-8000-000000000001',
      '7c440000-0000-4000-8000-000000000002') or email in ('crow-bg-a@example.invalid','crow-bg-b@example.invalid'))
    or exists(select from public.creator_profiles where display_handle='crow-bg-7c44-a') then
    raise exception 'Object or fixture collision'; end if;
  if (select md5(string_agg(e.evtname||'|'||coalesce(concat_ws('|',e.evtevent,e.evtenabled,
    e.evttags::text,pg_get_userbyid(e.evtowner),pg_get_functiondef(e.evtfoid)),''),
    E'\n' order by e.evtname)) from pg_event_trigger e) is distinct from '2feb84c8164aa60a21b5a170005f02ac' then
    raise exception 'Event triggers changed'; end if;
end $$;
