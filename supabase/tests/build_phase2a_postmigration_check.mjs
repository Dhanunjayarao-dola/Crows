// Offline projection of pre-existing metadata and records after additive 003.
import { readFileSync, writeFileSync } from 'node:fs';
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');
let sql = read('./phase2a_rehearsal_baseline.sql');
const replace = (a,b) => {
  if (!sql.includes(a)) throw Error('Missing expected SQL fragment: ' + a);
  sql = sql.replace(a,b);
};
const tables = "array['canonical_topics','syllabuses','syllabus_items','topic_progress','syllabus_item_progress','personal_roadmaps','roadmap_items','timetable_rules','timetable_rule_revisions','task_schedule_events']";
const taskCols = "array['topic_id','syllabus_item_id','roadmap_item_id','target_id','timetable_rule_id','rule_revision_id','nominal_date','planned_time','schedule_state','schedule_version','request_key']";
const targetCols = "array['roadmap_id','request_key']";
replace("where n.nspname in ('public','crow_private') and c.relkind", "where n.nspname in ('public','crow_private') and not (n.nspname='public' and c.relname=any("+tables+")) and c.relkind");
replace("where a.attnum>0 and not a.attisdropped", "where a.attnum>0 and not a.attisdropped and not (r.relname='preparation_tasks' and a.attname=any("+taskCols+")) and not (r.relname='preparation_targets' and a.attname=any("+targetCols+"))");
replace("from relations r join pg_constraint k on k.conrelid=r.oid", "from relations r join pg_constraint k on k.conrelid=r.oid where not (r.relname='preparation_tasks' and (k.conname='task_occurrence_identity' or pg_get_constraintdef(k.oid) ~ '\\m(topic_id|syllabus_item_id|roadmap_item_id|target_id|timetable_rule_id|rule_revision_id|nominal_date|planned_time|schedule_state|schedule_version|request_key)\\M')) and not (r.relname='preparation_targets' and pg_get_constraintdef(k.oid) ~ '\\m(roadmap_id|request_key)\\M')");
replace("from pg_indexes where schemaname in ('public','crow_private')", "from pg_indexes where schemaname in ('public','crow_private') and not (schemaname='public' and tablename=any("+tables+")) and indexname not in ('task_occurrence_unique','task_request_unique','task_owner_subject_date','target_request_unique','target_owner_date')");
replace("from pg_policies where schemaname in ('public','crow_private')", "from pg_policies where schemaname in ('public','crow_private') and not (schemaname='public' and tablename=any("+tables+"))");
replace("and p.prokind in ('f','p')", "and p.prokind in ('f','p') and p.proname not in ('prep_refs','validate_recurrence','recurrence_matches','guard_cancelled_task','validate_syllabus_item','validate_syllabus_scope','guard_mapped_topic','crow_preparation_change','crow_preparation_workspace')");
replace("where not t.tgisinternal and (n.nspname", "where not t.tgisinternal and t.tgname <> 'guard_cancelled_task' and not (n.nspname='public' and c.relname=any("+tables+")) and (n.nspname");
replace("select 'preparation_tasks' name,to_jsonb(t)::text", "select 'preparation_tasks' name,(to_jsonb(t) - "+taskCols+")::text");
replace("select 'preparation_targets',to_jsonb(t)::text", "select 'preparation_targets',(to_jsonb(t) - "+targetCols+")::text");
writeFileSync(new URL('./phase2a_postmigration_baseline.sql', import.meta.url),sql);
