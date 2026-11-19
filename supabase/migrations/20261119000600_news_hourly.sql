-- =========================================================================================================
-- News: read the feeds every hour instead of every 3 hours, so a new IPO story reaches the app sooner.
-- Only the schedule of the existing job 'ipobell-sync-news' changes.
-- =========================================================================================================

do $$
begin
  if exists (select 1 from cron.job where jobname = 'ipobell-sync-news') then
    perform cron.unschedule('ipobell-sync-news');
  end if;
end $$;

-- Every hour at :35.
select cron.schedule(
  'ipobell-sync-news',
  '35 * * * *',
  $$ select private.invoke_edge_function('sync-news', '{}'::jsonb); $$
);
