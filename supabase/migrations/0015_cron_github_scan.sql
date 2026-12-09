-- All scanning runs in GitHub Actions (.github/workflows/direct-scan.yml): Vercel no longer scans,
-- so the app stays far under the Hobby CPU limit, and public repositories get Actions minutes free.
-- GitHub's own schedule starts late or not at all, so the Supabase cron starts the workflow through
-- the GitHub API every 10 min instead of calling the Vercel tick. A run with nothing due ends in
-- seconds; the workflow's concurrency group queues at most one run behind a running one.
-- Needs the Vault secret github_dispatch_token: a token for this repository with Actions: write.
select cron.unschedule(jobid) from cron.job where jobname = 'direct-tick';
select cron.schedule('direct-github-scan', '*/10 * * * *', $$
  select net.http_post(
    url := 'https://api.github.com/repos/KhomenkoSerhii/Job-Search/actions/workflows/direct-scan.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'github_dispatch_token'),
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'job-search-cron',
      'Content-Type', 'application/json'
    ),
    body := '{"ref":"main","inputs":{"lanes":"auto"}}'::jsonb,
    timeout_milliseconds := 10000
  );
$$);
