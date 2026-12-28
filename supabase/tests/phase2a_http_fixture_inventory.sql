-- Read-only inventory of test fixtures, no account information.
select jsonb_build_object(
 'topics',(select count(*) from public.canonical_topics where title like 'CROW-2A-HTTP-%'
   or id='7c430000-0000-4000-8000-000000000020'),
 'syllabuses',(select count(*) from public.syllabuses where id='7c430000-0000-4000-8000-000000000021'),
 'items',(select count(*) from public.syllabus_items where id='7c430000-0000-4000-8000-000000000022'),
 'tasks',(select count(*) from public.preparation_tasks where title like 'CROW-2A-HTTP-%'),
 'rules',(select count(*) from public.timetable_rules where title like 'CROW-2A-HTTP-%'),
 'roadmaps',(select count(*) from public.personal_roadmaps where title like 'CROW-2A-HTTP-%'),
 'targets',(select count(*) from public.preparation_targets where title like 'CROW-2A-HTTP-%'),
 'progress',(select count(*) from public.syllabus_item_progress where syllabus_item_id='7c430000-0000-4000-8000-000000000022')
) as inventory;
