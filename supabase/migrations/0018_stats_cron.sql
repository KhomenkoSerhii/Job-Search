-- Hourly snapshot of the «Статистика» counters (0017); the last one of a Kyiv day stands for it.
select cron.schedule('direct-stats-snapshot', '5 * * * *', $$ select direct_stats_snapshot(); $$);
