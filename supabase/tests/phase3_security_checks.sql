-- Append inside the rollback-only 005 rehearsal. Never execute independently.
do $$
declare t text; f text;
begin
  foreach t in array array['daily_briefings','briefing_follows','briefing_saves','briefing_reach','briefing_feedback','briefing_reports'] loop
    if not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass) then
      raise exception 'RLS missing on %',t; end if;
    if has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE') or
       has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE') then
      raise exception 'Unexpected direct client grant on %',t; end if;
  end loop;
  foreach f in array array['public.crow_briefing_claim()','public.crow_briefing_finish(uuid,uuid,integer,text,boolean,boolean)'] loop
    if has_function_privilege('anon',f,'EXECUTE') or has_function_privilege('authenticated',f,'EXECUTE') then
      raise exception 'Worker function exposed: %',f; end if;
  end loop;
  if has_function_privilege('anon','public.crow_briefings(text,text,text,text,text,boolean,boolean,uuid,text)','EXECUTE') then
    raise exception 'Anonymous discovery exposed'; end if;
  if not has_function_privilege('authenticated','public.crow_briefings(text,text,text,text,text,boolean,boolean,uuid,text)','EXECUTE') then
    raise exception 'Authenticated discovery unavailable'; end if;
  if exists(select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'crow_briefing%' and p.prosecdef
      and not coalesce(p.proconfig,'{}') @> array['search_path=""']) then
    raise exception 'Review SECURITY DEFINER search paths'; end if;
end $$;
-- Success is structural only. Role/ownership and HTTP tests require separate fixtures.
select 'Phase 3 structural checks passed; verify rollback separately' as result;
