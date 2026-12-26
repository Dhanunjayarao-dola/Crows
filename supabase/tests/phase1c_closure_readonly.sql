-- Run as the trusted project operator in the approved development project.
-- Aggregate-only, read-only checks. Do not run the fixture suite on this occupied database.
begin read only;
with
expected_tables(name) as (values
  ('profiles'),('roles'),('user_roles'),('creator_profiles'),('institutes'),
  ('institute_members'),('faculty_profiles'),('verification_requests'),('languages'),
  ('exams'),('subjects'),('exam_subjects'),('preparation_tasks'),('preparation_targets'),
  ('notifications'),('audit_logs')),
expected_functions(name) as (values
  ('crow_request_deletion'),('crow_activate_creator'),('crow_creators'),('crow_shared_tasks'),
  ('crow_invite'),('crow_create_institute'),('crow_invitations'),('crow_accept'),
  ('crow_memberships'),('crow_dashboard'),('crow_academies')),
expected_exams(slug) as (values ('rrb-je'),('rrb-ntpc'),('ssc-je'),('ssc-cgl'),('gate'),
  ('banking'),('upsc-cse'),('state-psc'),('other-exams')),
expected_subjects(slug) as (values ('network-theory'),('control-systems'),('strength-of-materials'),
  ('thermodynamics'),('quantitative-aptitude'),('general-intelligence'),('general-awareness'),
  ('indian-polity'),('english-comprehension'),('data-interpretation')),
expected_languages(code) as (values ('en'),('hi'),('te'),('ta'),('kn'),('mr'),('bn')),
expected_pairs as (
  select e.slug as exam, s.slug as subject from expected_exams e cross join expected_subjects s
  where (e.slug in ('rrb-je','ssc-je','gate') and s.slug in ('network-theory','control-systems',
    'strength-of-materials','thermodynamics','quantitative-aptitude','general-intelligence'))
  or (e.slug in ('rrb-ntpc','ssc-cgl') and s.slug in ('quantitative-aptitude','general-intelligence',
    'general-awareness','english-comprehension'))
  or (e.slug='banking' and s.slug in ('quantitative-aptitude','general-intelligence',
    'english-comprehension','data-interpretation','general-awareness'))
  or (e.slug in ('upsc-cse','state-psc') and s.slug in ('indian-polity','general-awareness','quantitative-aptitude'))
),
actual_pairs as (
  select e.slug as exam,s.slug as subject from public.exam_subjects x
  join public.exams e on e.id=x.exam_id join public.subjects s on s.id=x.subject_id
),
table_checks as (
  select bool_and(c.oid is not null and c.relrowsecurity) as rls_enabled
  from expected_tables t left join pg_class c on c.oid=to_regclass('public.'||t.name)
),
function_checks as (
  select count(distinct p.proname)=11 and bool_and(p.prosecdef
    and exists(select from unnest(p.proconfig) x where x like 'search_path=%')
    and not has_function_privilege('anon',p.oid,'EXECUTE')
    and has_function_privilege('authenticated',p.oid,'EXECUTE')) as rpc_restricted
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  join expected_functions f on f.name=p.proname where n.nspname='public'
)
select jsonb_build_object(
  'checked_at',now(),
  'public_rls_enabled', (select rls_enabled from table_checks),
  'private_rls_enabled',coalesce((select relrowsecurity from pg_class where oid=to_regclass('crow_private.invites')),false),
  'restricted_rpcs',(select rpc_restricted from function_checks),
  'public_policy_count',(select count(*) from pg_policies where schemaname='public'
    and tablename in (select name from expected_tables)),
  'anon_has_table_reads',exists(select from expected_tables t where has_table_privilege('anon', 'public.'||t.name,'SELECT')),
  'sensitive_table_reads',exists(select from unnest(array['roles','institutes','institute_members',
    'faculty_profiles','verification_requests','audit_logs']) t where has_table_privilege('authenticated','public.'||t,'SELECT')),
  'private_invites_readable',has_table_privilege('authenticated','crow_private.invites','SELECT'),
  'protected_columns_writable',has_column_privilege('authenticated','public.profiles','account_status','UPDATE')
    or has_column_privilege('authenticated','public.creator_profiles','verification_status','UPDATE')
    or has_table_privilege('authenticated','public.user_roles','INSERT'),
  'taxonomy_counts',jsonb_build_object('exams',(select count(*) from public.exams),
    'subjects',(select count(*) from public.subjects),'languages',(select count(*) from public.languages),
    'exam_subjects',(select count(*) from public.exam_subjects)),
  'taxonomy_keys_match',not exists(select slug from expected_exams except select slug from public.exams)
    and not exists(select slug from expected_subjects except select slug from public.subjects)
    and not exists(select code from expected_languages except select code from public.languages)
    and not exists(select * from expected_pairs except select * from actual_pairs)
    and not exists(select * from actual_pairs except select * from expected_pairs),
  'auth_accounts',(select count(*) from auth.users),
  'confirmed_accounts',(select count(*) from auth.users where email_confirmed_at is not null),
  'profiles',(select count(*) from public.profiles),
  'preparation_tasks',(select count(*) from public.preparation_tasks),
  'preparation_targets',(select count(*) from public.preparation_targets),
  'test_academies',(select count(*) from public.institutes where slug ~ '^crow-test-[ab]-[a-f0-9]{8}$'),
  'revoked_test_memberships',(select count(*) from public.institute_members m join public.institutes i
    on i.id=m.institute_id where i.slug ~ '^crow-test-[ab]-[a-f0-9]{8}$' and m.status='revoked'),
  'expired_test_invites',(select count(*) from crow_private.invites v join public.institutes i
    on i.id=v.institute_id where i.slug ~ '^crow-test-[ab]-[a-f0-9]{8}$'
    and v.accepted_at is null and v.cancelled_at is null and v.expires_at<now()),
  'migration_history_exists',to_regclass('supabase_migrations.schema_migrations') is not null
) as phase1c_closure;
rollback;
