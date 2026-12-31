-- Aggregate only. Run through the authorized Supabase CLI with --read-only.
select jsonb_build_object(
  'database_bytes', pg_database_size(current_database()),
  'storage_bytes', (select coalesce(sum(case when metadata->>'size' ~ '^[0-9]+$'
    then (metadata->>'size')::bigint else 0 end),0) from storage.objects),
  'database_connections', (select count(*) from pg_stat_activity where datname=current_database()),
  'video_processing', (select count(*) from public.daily_briefings where status='processing')
) as usage;
