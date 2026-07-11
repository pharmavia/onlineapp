-- ================================================================
-- 07_DOSE_REMINDERS.sql
-- Server-side scheduled push notifications for PharmaVia
-- Run after 06_PUSH_NOTIFICATIONS.sql
-- ================================================================

-- ----------------------------------------------------------------
-- 1. Add reminder_sent column to doses
--    Prevents the scheduled function from re-delivering the same
--    push if the cron fires more than once within the time window.
-- ----------------------------------------------------------------
ALTER TABLE public.doses
  ADD COLUMN IF NOT EXISTS reminder_sent BOOLEAN NOT NULL DEFAULT false;

-- Partial index: the cron query only touches unreminded SCHEDULED doses
CREATE INDEX IF NOT EXISTS idx_doses_reminder_pending
  ON public.doses (date, time, patient_id)
  WHERE status = 'SCHEDULED' AND reminder_sent = false;

-- ----------------------------------------------------------------
-- 2. Enable required extensions
--    Do this FIRST in the Supabase Dashboard:
--      Database → Extensions → enable "pg_cron" and "pg_net"
--    Then run this file.
-- ----------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ----------------------------------------------------------------
-- 3. Schedule the Edge Function every 5 minutes
--
--    Replace the two placeholders before running:
--      YOUR_PROJECT_REF  → Supabase Dashboard → Settings → General
--                          (the subdomain of your Supabase URL)
--      YOUR_ANON_KEY     → Supabase Dashboard → Settings → API
--                          → Project API keys → anon / public
--
--    Optionally, generate a CRON_SECRET and:
--      a) Add it to Supabase Edge Function secrets:
--           supabase secrets set CRON_SECRET=<random_string>
--      b) Add the header to the request below:
--           '{"Content-Type":"application/json","x-cron-secret":"<random_string>"}'
-- ----------------------------------------------------------------

-- Remove existing schedule if re-running this script
SELECT cron.unschedule('send-dose-reminders')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'send-dose-reminders');

-- Create the 5-minute schedule
SELECT cron.schedule(
  'send-dose-reminders',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url     := 'https://pqgjokbzopqcodakfhtw.supabase.co/functions/v1/send-dose-reminders',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBxZ2pva2J6b3BxY29kYWtmaHR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI1NjgyMzEsImV4cCI6MjA5ODE0NDIzMX0.U2lBJyCiR-TIN-FXJZWPdWsXGzHDUDECxVZr_o3nBZM","x-cron-secret":"PV-pqgjok-2026-r9mX4nKz7pQ"}'::jsonb,
    body    := '{}'::jsonb
  ) AS request_id;
  $$
);

-- ----------------------------------------------------------------
-- 4. Verify the schedule was created
-- ----------------------------------------------------------------
SELECT jobid, jobname, schedule, command
FROM cron.job
WHERE jobname = 'send-dose-reminders';

-- ----------------------------------------------------------------
-- DEPLOY THE EDGE FUNCTION
-- ----------------------------------------------------------------
-- After running this SQL, deploy the Edge Function:
--   supabase functions deploy send-dose-reminders
--
-- Required Edge Function secrets (same as send-push):
--   supabase secrets set VAPID_PUBLIC_KEY=<your_key>
--   supabase secrets set VAPID_PRIVATE_KEY=<your_key>
--   supabase secrets set VAPID_SUBJECT=mailto:admin@pharmavia.it
--
-- CRON_SECRET (already baked into the pg_cron headers above):
--   supabase secrets set CRON_SECRET=PV-pqgjok-2026-r9mX4nKz7pQ
--
-- Test manually:
--   curl -X POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/send-dose-reminders \
--        -H "Authorization: Bearer YOUR_ANON_KEY" \
--        -H "Content-Type: application/json" \
--        -d '{}'
--
-- ----------------------------------------------------------------
-- ROLLBACK
-- ----------------------------------------------------------------
-- SELECT cron.unschedule('send-dose-reminders');
-- ALTER TABLE public.doses DROP COLUMN IF EXISTS reminder_sent;
-- DROP INDEX IF EXISTS idx_doses_reminder_pending;
