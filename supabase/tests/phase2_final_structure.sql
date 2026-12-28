-- Read-only post-004 structural and function-body verification.
with expected(schema_name,function_name,body_hash) as (values ('public','crow_shared_tasks','817a251b39934d2b063f5369f4efb92c'),
('crow_private','shared_study_metrics','5333ae3e3592c452b6518b183612dc04'),
('public','crow_study_metrics','ad731d2a9d8393885aa50df62804500f'),
('public','crow_storage_owner','af7d658ce4095014b2a1515391476344'),
('public','crow_study_transition','3981f0a8603906c267f8544db96aab0f'),
('public','crow_study_snapshot','138d09e02df08eab04cfc158c3972458'),
('public','crow_study_change','c07bd04eb6301cc3d8dde078fb34233c'),
('public','crow_shared_preparation','6b6330eb43cae6c91b5a1975182f0e38')),
tables(name) as (values ('study_sessions'),('study_intervals'),('study_manual_entries'),('preparation_diary'),
 ('study_documents'),('document_progress'),('document_marks'),('preparation_share_settings'),
 ('preparation_share_days'),('preparation_share_tasks'),('preparation_share_topics'))
select jsonb_build_object(
 'functions_expected',(select count(*) from expected),
 'functions_matching',(select count(*) from expected e join pg_namespace n on n.nspname=e.schema_name
   join pg_proc p on p.pronamespace=n.oid and p.proname=e.function_name where md5(p.prosrc)=e.body_hash),
 'tables_rls',(select count(*) from tables t join pg_class c on c.oid=to_regclass('public.'||t.name) where c.relrowsecurity),
 'tables_expected',(select count(*) from tables),
 'anon_table_grants',(select count(*) from tables t where has_table_privilege('anon','public.'||t.name,'select,insert,update,delete')),
 'authenticated_write_grants',(select count(*) from tables t where has_table_privilege('authenticated','public.'||t.name,'insert,update,delete')),
 'policies',(select count(*) from pg_policies p join tables t on p.tablename=t.name where p.schemaname='public'),
 'storage_policies',(select jsonb_agg(policyname order by policyname) from pg_policies where schemaname='storage'
   and policyname in ('crow_pdf_guard','crow_pdf_read','crow_pdf_insert','crow_pdf_delete')),
 'bucket_private',(select not public and file_size_limit=20971520 from storage.buckets where id='crow-study-pdfs'),
 'storage_objects_rls',(select relrowsecurity from pg_class where oid='storage.objects'::regclass),
 'rpc_anon_denied',not has_function_privilege('anon','public.crow_study_snapshot()','execute')
   and not has_function_privilege('anon','public.crow_shared_preparation(text)','execute'),
 'rpc_authenticated',has_function_privilege('authenticated','public.crow_study_transition(text,jsonb)','execute'),
 'document_fk',exists(select from pg_constraint where conname='study_document_owner' and convalidated),
 'named_indexes_valid',(select count(*) from pg_index i join pg_class c on c.oid=i.indexrelid
   where c.relname in ('study_one_open','study_owner_time','study_one_open_interval',
     'study_manual_owner_day','document_marks_page') and i.indisvalid and i.indisready),
 'unvalidated_constraints',(select count(*) from pg_constraint c join tables t
   on c.conrelid=to_regclass('public.'||t.name) where not c.convalidated),
 'restrictive_storage_guard',exists(select from pg_policies where schemaname='storage'
   and tablename='objects' and policyname='crow_pdf_guard' and permissive='RESTRICTIVE'
   and qual is not null and with_check is not null),
 'history',(select jsonb_agg(version order by version) from supabase_migrations.schema_migrations)
) as verification;
