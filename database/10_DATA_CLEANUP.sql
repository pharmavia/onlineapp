-- ================================================================
-- 10_DATA_CLEANUP.sql
-- 1. Allow caregivers to update their own notification delay preference.
-- 2. Automatic cleanup of old doses and vitals to keep tables lean.
-- Run after 09_CAREGIVER_NOTIFICATIONS.sql
-- ================================================================

-- ----------------------------------------------------------------
-- 1. Caregiver connection self-update policy
--    The existing connections_update policy only allows the PATIENT
--    to modify a connection row (e.g. change permissions). But the
--    caregiver also needs to update caregiver_missed_delay_minutes
--    on their own side. This second policy grants caregivers the
--    right to UPDATE rows where they are the caregiver.
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS connections_caregiver_self_update ON public.connections;
CREATE POLICY connections_caregiver_self_update ON public.connections
  FOR UPDATE
  USING     (caregiver_id = auth.uid())
  WITH CHECK (caregiver_id = auth.uid());

-- ----------------------------------------------------------------
-- 2. Old doses cleanup
--    Keep the last 365 days of dose history per patient.
--    With 10 k users × 5 medications × 2 doses/day this caps the
--    doses table at ≈ 36.5 M rows instead of growing indefinitely.
--    Runs daily at 02:30 UTC (same window as notification cleanup).
-- ----------------------------------------------------------------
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

-- ----------------------------------------------------------------
-- 3. Old vitals cleanup
--    Keep the last 730 days (2 years) of vital records.
--    Runs daily at 03:00 UTC.
-- ----------------------------------------------------------------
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

-- ----------------------------------------------------------------
-- 4. Verify all scheduled jobs
-- ----------------------------------------------------------------
SELECT jobid, jobname, schedule
FROM cron.job
WHERE jobname IN (
  'send-dose-reminders',
  'cleanup-old-notifications',
  'cleanup-old-doses',
  'cleanup-old-vitals'
);

-- ----------------------------------------------------------------
-- ROLLBACK
-- ----------------------------------------------------------------
-- DROP POLICY IF EXISTS connections_caregiver_self_update ON public.connections;
-- SELECT cron.unschedule('cleanup-old-doses');
-- SELECT cron.unschedule('cleanup-old-vitals');
