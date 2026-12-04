-- The startup lane is scanned in GitHub Actions (.github/workflows/direct-scan.yml), so the
-- Supabase cron ticks only the main lane. Same job as 0002 with a body naming the lane;
-- cron.schedule with an existing name replaces that job.
select cron.schedule('direct-tick', '*/10 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'direct_app_url') || '/api/direct/tick',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'direct_cron_secret'), 'Content-Type', 'application/json'),
    body := '{"lane":"main"}'::jsonb,
    timeout_milliseconds := 125000
  );
$$);
