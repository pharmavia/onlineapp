-- ================================================================
-- PHARMAVIA — SCRIPT 2/3: SCHEDULED JOBS (pg_cron)
-- ================================================================
-- Prerequisites (enable in Supabase Dashboard → Database → Extensions):
--   • pg_cron
--   • pg_net
--
-- Replace the two placeholders before running:
--   YOUR_ANON_KEY  → Supabase Dashboard → Settings → API → anon/public
--   (project ref is already hard-coded from your Supabase URL)
--
-- CRON_SECRET is already set in your Edge Function secrets.
-- ================================================================

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- ── 1. Dose reminders — every minute ─────────────────────────────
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

-- ── 2. Notification retention — keep last 30 days ─────────────────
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

-- ── 3. Dose history — keep last 365 days (TAKEN / MISSED only) ────
SELECT cron.unschedule('cleanup-old-doses')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-old-doses');

SELECT cron.schedule(
  'cleanup-old-doses',
  '30 2 * * *',
  $$
  DELETE FROM public.doses
  WHERE date < (CURRENT_DATE - INTERVAL '365 days')
    AND status IN ('TAKEN', 'MISSED', 'SKIPPED');
  $$
);

-- ── 4. Vitals history — keep last 730 days ────────────────────────
SELECT cron.unschedule('cleanup-old-vitals')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'cleanup-old-vitals');

SELECT cron.schedule(
  'cleanup-old-vitals',
  '0 3 * * *',
  $$
  DELETE FROM public.vitals
  WHERE timestamp < EXTRACT(EPOCH FROM (NOW() - INTERVAL '730 days')) * 1000;
  $$
);

-- ── Verify ────────────────────────────────────────────────────────
SELECT jobid, jobname, schedule
FROM cron.job
WHERE jobname IN (
  'send-dose-reminders',
  'cleanup-old-notifications',
  'cleanup-old-doses',
  'cleanup-old-vitals'
);
