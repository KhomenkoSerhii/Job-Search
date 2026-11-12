create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
-- Run once before this file, with real values:
--   select vault.create_secret('https://<your-app>.vercel.app', 'direct_app_url');
--   select vault.create_secret('<DIRECT_CRON_SECRET>', 'direct_cron_secret');
select cron.schedule('direct-tick', '*/10 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'direct_app_url') || '/api/direct/tick',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'direct_cron_secret'), 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 125000
  );
$$);
