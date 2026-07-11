-- ================================================================
-- 09_CAREGIVER_NOTIFICATIONS.sql
-- Per-dose notification routing + caregiver missed-dose alerts
-- Run after 08_NOTIFICATION_CLEANUP.sql
-- ================================================================

-- ----------------------------------------------------------------
-- 1. notify_user_id on doses
--    Who receives the dose reminder for this specific dose?
--    Defaults to patient_id, but if a caregiver added the medication
--    they receive the reminder instead of the patient.
-- ----------------------------------------------------------------
ALTER TABLE public.doses
  ADD COLUMN IF NOT EXISTS notify_user_id UUID REFERENCES public.profiles(id);

-- Backfill existing rows so the column is never NULL
UPDATE public.doses SET notify_user_id = patient_id WHERE notify_user_id IS NULL;

-- Index for the edge function query
CREATE INDEX IF NOT EXISTS idx_doses_notify_user
  ON public.doses(notify_user_id)
  WHERE status = 'SCHEDULED';

-- ----------------------------------------------------------------
-- 2. caregiver_notified on doses
--    Prevents the cron from sending duplicate "missed dose" alerts
--    to caregivers when it fires every minute.
-- ----------------------------------------------------------------
ALTER TABLE public.doses
  ADD COLUMN IF NOT EXISTS caregiver_notified BOOLEAN NOT NULL DEFAULT false;

-- ----------------------------------------------------------------
-- 3. caregiver_missed_delay_minutes on connections
--    How many minutes after the scheduled dose time before the
--    caregiver is notified that the patient missed the dose.
--    Default: 10 minutes.
-- ----------------------------------------------------------------
ALTER TABLE public.connections
  ADD COLUMN IF NOT EXISTS caregiver_missed_delay_minutes INT NOT NULL DEFAULT 10;

-- ----------------------------------------------------------------
-- ROLLBACK
-- ----------------------------------------------------------------
-- ALTER TABLE public.doses DROP COLUMN IF EXISTS notify_user_id;
-- ALTER TABLE public.doses DROP COLUMN IF EXISTS caregiver_notified;
-- ALTER TABLE public.connections DROP COLUMN IF EXISTS caregiver_missed_delay_minutes;
