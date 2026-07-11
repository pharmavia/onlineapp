-- ================================================================
-- 08_NOTIFICATION_CLEANUP.sql
-- Automatic notification retention, per-dose reminder lead time,
-- and improved cron precision (per-minute schedule).
-- Run after 07_DOSE_REMINDERS.sql
-- ================================================================

-- ----------------------------------------------------------------
-- 1. Per-medication configurable reminder lead time
--    Users can choose to be notified 0/5/10/15/30/60 min before
--    the scheduled dose time. Default 0 = notify at exact time.
-- ----------------------------------------------------------------
ALTER TABLE public.medications
  ADD COLUMN IF NOT EXISTS reminder_minutes_before INT NOT NULL DEFAULT 0;

-- The dose row stores a snapshot of the medication's lead-time setting
-- at the moment the dose was generated, so changes to the medication
-- do not retroactively alter already-generated dose reminders.
ALTER TABLE public.doses
  ADD COLUMN IF NOT EXISTS reminder_minutes_before INT NOT NULL DEFAULT 0;

-- ----------------------------------------------------------------
-- 2. Automatic notification cleanup
--    Retains the last 30 days of in-app notifications per user.
--    With 10 000 users each getting ~5 notifications/day this caps
--    the user_notifications table at ≈1.5 M rows (vs. unbounded
--    growth without cleanup).
--    Runs daily at 02:00 UTC (03:00 Italy winter / 04:00 DST).
-- ----------------------------------------------------------------
SELECT cron.unschedule('cleanup-old-notifications')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-old-notifications');

SELECT cron.schedule(
  'cleanup-old-notifications',
  '0 2 * * *',
  $$
  DELETE FROM public.user_notifications
  WHERE created_at < NOW() - INTERVAL '30 days';
  $$
);

-- ----------------------------------------------------------------
-- 3. Change dose-reminder cron: every minute instead of every 5
--    This improves precision from ±5 min to ±1 min without any
--    extra cost — each run only queries a narrow 2-minute window.
-- ----------------------------------------------------------------
SELECT cron.unschedule('send-dose-reminders')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'send-dose-reminders');

SELECT cron.schedule(
  'send-dose-reminders',
  '* * * * *',
  $$
  SELECT net.http_post(
    url     := 'https://pqgjokbzopqcodakfhtw.supabase.co/functions/v1/send-dose-reminders',
    headers := '{"Content-Type":"application/json","Authorization":"Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBxZ2pva2J6b3BxY29kYWtmaHR3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI1NjgyMzEsImV4cCI6MjA5ODE0NDIzMX0.U2lBJyCiR-TIN-FXJZWPdWsXGzHDUDECxVZr_o3nBZM","x-cron-secret":"PV-pqgjok-2026-r9mX4nKz7pQ"}'::jsonb,
    body    := '{}'::jsonb
  ) AS request_id;
  $$
);

-- ----------------------------------------------------------------
-- 4. Verify all jobs
-- ----------------------------------------------------------------
SELECT jobid, jobname, schedule
FROM cron.job
WHERE jobname IN ('send-dose-reminders', 'cleanup-old-notifications');

-- ----------------------------------------------------------------
-- ROLLBACK
-- ----------------------------------------------------------------
-- SELECT cron.unschedule('cleanup-old-notifications');
-- SELECT cron.unschedule('send-dose-reminders');
-- ALTER TABLE public.medications DROP COLUMN IF EXISTS reminder_minutes_before;
-- ALTER TABLE public.doses        DROP COLUMN IF EXISTS reminder_minutes_before;
