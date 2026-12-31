-- Use the CLI --read-only flag and the explicit CROW Production project ref.
select now() as checked_at,
  (select count(*) from auth.users) as auth_users,
  (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind in ('r','p','v','m','f')) as public_relations,
  to_regnamespace('crow_private') is not null as crow_private_exists,
  to_regclass('supabase_migrations.schema_migrations') is not null as history_exists,
  (select count(*) from storage.buckets) as storage_buckets,
  (select count(*) from pg_event_trigger where evtenabled <> 'D') as enabled_event_triggers,
  exists(select from pg_event_trigger where evtname='ensure_rls' and evtenabled <> 'D'
    and position('enable row level security' in lower(pg_get_functiondef(evtfoid)))>0) as automatic_rls;
