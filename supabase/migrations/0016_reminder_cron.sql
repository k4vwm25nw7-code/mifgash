-- Every 30 minutes, POST to the send-lesson-reminders Edge Function so it can
-- push day-ahead and soon lesson reminders. Vault secret cron_secret must match
-- the function's CRON_SECRET env var. Disable: select cron.unschedule('send-lesson-reminders');

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule(j.jobid)
from cron.job as j
where j.jobname = 'send-lesson-reminders';

select cron.schedule(
  'send-lesson-reminders',
  '*/30 * * * *',
  $$
  select net.http_post(
    url := 'https://splafkvueovbfavyllfd.supabase.co/functions/v1/send-lesson-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);