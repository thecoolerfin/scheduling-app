-- Optional: web push reminders at alarm time for iPhone (web app) users.
-- Run once in the SQL editor AFTER deploying the send-reminders function.
-- Replace the two placeholders first. Needs the pg_cron and pg_net extensions
-- (Database > Extensions in the Supabase dashboard; both are free).

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'send-reminders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'YOUR-CRON-SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- To stop it: select cron.unschedule('send-reminders');
