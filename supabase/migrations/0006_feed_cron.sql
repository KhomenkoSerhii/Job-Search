-- Daily purge of closed Feed rows (04:17 UTC, off the */10 tick minutes).
select cron.schedule('direct-feed-purge', '17 4 * * *', $$ select direct_feed_purge(); $$);
