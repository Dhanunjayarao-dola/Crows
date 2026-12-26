-- Before 001, in the verified development project's SQL Editor as postgres.
-- No row content, identifiers or secrets are returned.
begin read only;
select current_user = 'postgres' as migration_owner,
  has_schema_privilege('authenticated','public','USAGE') as authenticated_schema_usage,
  not exists(select from auth.users) as auth_empty,
  to_regnamespace('crow_private') is null as private_schema_available,
  not exists(select from pg_class c where c.relnamespace='public'::regnamespace
    and c.relkind in ('r','p','v','m','f','S')) as public_has_no_relations,
  not exists(select from pg_proc where pronamespace='public'::regnamespace
    and (proname in ('has_role','is_institute_admin','handle_updated_at','handle_new_auth_user')
      or left(proname,5)='crow_')) as function_names_available,
  not exists(select from pg_trigger where tgrelid='auth.users'::regclass
    and not tgisinternal) as auth_has_no_custom_triggers,
  (select count(*)=5 from information_schema.columns where table_schema='auth'
    and table_name='users' and column_name in
    ('email','email_confirmed_at','is_anonymous','banned_until','raw_user_meta_data')) as auth_columns_ready,
  exists(select from pg_available_extensions where name='pgcrypto') as pgcrypto_available,
  (select count(*) from pg_event_trigger where evtenabled <> 'D') as enabled_event_triggers;
rollback;
