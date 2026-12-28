-- Removes only the exact fixtures created by the single-account acceptance run.
-- All checks and deletes are atomic. Any unexpected reference aborts the transaction.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
do $$
declare
  m text := 'CROW-P2-08e2a249-d736-43c1-9f72-abbd607d1fb6';
  topic uuid; fixture_owner uuid; fixture_rule uuid; roadmap uuid; target uuid;
begin
  select t.id,t.owner_id into strict topic,fixture_owner from public.canonical_topics t where title=m||' topic';
  select id into strict fixture_rule from public.timetable_rules where title=m||' rule' and user_id=fixture_owner;
  select id into strict roadmap from public.personal_roadmaps where title=m||' roadmap' and user_id=fixture_owner;
  select id into strict target from public.preparation_targets where title=m||' target' and user_id=fixture_owner;
  if (select count(*) from public.preparation_tasks where user_id=fixture_owner and title in (m||' task',m||' rule'))<>4
    or exists(select from public.preparation_tasks where timetable_rule_id=fixture_rule and
      (user_id<>fixture_owner or title<>m||' rule'))
    or exists(select from public.study_sessions where topic_id=topic and
      (user_id<>fixture_owner or state<>'saved' or document_id is not null))
    or exists(select from public.preparation_share_settings where user_id=fixture_owner and
      (show_duration or show_progress or show_streaks))
    or exists(select from public.preparation_share_tasks x join public.preparation_tasks t on t.id=x.task_id
      where x.user_id=fixture_owner and not (t.user_id=fixture_owner and t.title in (m||' task',m||' rule')))
    or exists(select from public.preparation_share_topics where user_id=fixture_owner and topic_id<>topic)
    or exists(select from public.preparation_share_days where user_id=fixture_owner and day<>
      (select (created_at at time zone 'Asia/Kolkata')::date from public.canonical_topics where id=topic))
    or exists(select from public.roadmap_items where target_id=target and roadmap_id<>roadmap)
  then raise exception 'Fixture scope changed; review manually'; end if;
  delete from public.preparation_share_tasks where user_id=fixture_owner and task_id in
    (select id from public.preparation_tasks where user_id=fixture_owner and title in (m||' task',m||' rule'));
  delete from public.preparation_share_topics where user_id=fixture_owner and topic_id=topic;
  delete from public.preparation_share_days where user_id=fixture_owner;
  delete from public.preparation_share_settings where user_id=fixture_owner;
  delete from public.study_intervals where session_id in
    (select id from public.study_sessions where user_id=fixture_owner and topic_id=topic);
  delete from public.study_sessions where user_id=fixture_owner and topic_id=topic;
  delete from public.task_schedule_events where user_id=fixture_owner and task_id in
    (select id from public.preparation_tasks where user_id=fixture_owner and title in (m||' task',m||' rule'));
  delete from public.preparation_tasks where user_id=fixture_owner and title in (m||' task',m||' rule');
  delete from public.timetable_rule_revisions where rule_id=fixture_rule;
  delete from public.timetable_rules where id=fixture_rule and user_id=fixture_owner;
  delete from public.roadmap_items where roadmap_id=roadmap;
  delete from public.preparation_targets where id=target and user_id=fixture_owner;
  delete from public.personal_roadmaps where id=roadmap and user_id=fixture_owner;
  delete from public.topic_progress where user_id=fixture_owner and topic_id=topic;
  delete from public.canonical_topics where id=topic and canonical_topics.owner_id=fixture_owner;
end $$;
commit;
