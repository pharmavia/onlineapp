-- ================================================================
-- PHARMAVIA DATABASE SETUP - SCRIPT 3 of 4
-- FINAL SETUP: BACK-FILL + VERIFICATION
-- ================================================================
-- Run THIRD in Supabase SQL Editor (after 02_ENABLE_RLS_POLICIES.sql)
-- Safe to re-run.
--
-- Purpose: ensures columns that were added over time are present in
-- any pre-existing database. Fresh installs already have all of these
-- from 01_CREATE_TABLES.sql, so the ADD COLUMN lines are a no-op.
-- ================================================================

-- ================================================================
-- ENSURE ALL PROFILE COLUMNS EXIST (idempotent — safe on any DB)
-- ================================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS show_intro             BOOLEAN  DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS viewed_sections        TEXT[]   DEFAULT '{}';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS registration_status    TEXT     DEFAULT 'active';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS subscription_status    TEXT     DEFAULT 'inactive';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS loyalty_card_number    TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS patient_code           TEXT     UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS streak                 INTEGER  DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url             TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone                  TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS tax_code               TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS consent_accepted_at    TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS privacy_policy_version TEXT     DEFAULT '2026-06-28';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS delivery_address       TEXT;

-- ================================================================
-- ENSURE MEDICATION THRESHOLD COLUMN EXISTS (idempotent)
-- ================================================================
ALTER TABLE public.medications ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER DEFAULT 5;

-- Clean up legacy policy replaced by find_patient_by_code() function
DROP POLICY IF EXISTS profiles_patient_code_lookup ON public.profiles;

-- ================================================================
-- BACK-FILL: replace NULLs with safe defaults
-- ================================================================
UPDATE public.profiles SET viewed_sections     = '{}'        WHERE viewed_sections     IS NULL;
UPDATE public.profiles SET show_intro          = true        WHERE show_intro          IS NULL;
UPDATE public.profiles SET registration_status = 'active'   WHERE registration_status IS NULL;
UPDATE public.profiles SET subscription_status = 'inactive' WHERE subscription_status IS NULL;

-- ================================================================
-- ENSURE DELIVERY & INTEGRATION COLUMNS EXIST (idempotent)
-- Added in v2.x — safe no-op on fresh installs from 01_CREATE_TABLES.sql
-- ================================================================
ALTER TABLE public.pharmacies
  ADD COLUMN IF NOT EXISTS webhook_url       TEXT,
  ADD COLUMN IF NOT EXISTS supports_delivery BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delivery_radius   SMALLINT NOT NULL DEFAULT 5;

ALTER TABLE public.refill_requests
  ADD COLUMN IF NOT EXISTS fulfillment_type TEXT NOT NULL DEFAULT 'PICKUP',
  ADD COLUMN IF NOT EXISTS delivery_address TEXT,
  ADD COLUMN IF NOT EXISTS delivery_notes   TEXT;

-- Partial index for fast active delivery lookups
CREATE INDEX IF NOT EXISTS idx_refill_requests_fulfillment
  ON public.refill_requests(pharmacy_id, fulfillment_type)
  WHERE status IN ('PENDING', 'READY');

-- ================================================================
-- PUSH_SUBSCRIPTIONS (PWA notifications) — idempotent
-- ================================================================
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL,
  p256dh     TEXT,
  auth       TEXT,
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE(endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON public.push_subscriptions(user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS push_sub_self ON public.push_subscriptions;
CREATE POLICY push_sub_self ON public.push_subscriptions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ================================================================
-- VERIFICATION — confirm everything is wired up before testing
-- ================================================================

-- 1. All 13 tables present (including push_subscriptions)
SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;

-- 2. RLS enabled on every table (all rows → rls_enabled = true)
SELECT tablename, rowsecurity AS rls_enabled
FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;

-- 3. Policy count per table
SELECT tablename, COUNT(*) AS policy_count
FROM pg_policies WHERE schemaname = 'public'
GROUP BY tablename ORDER BY tablename;

-- 4. Signup trigger exists
SELECT trigger_name, event_object_table
FROM information_schema.triggers
WHERE trigger_name = 'on_auth_user_created';

-- 5. Helper functions exist
SELECT proname, prosrc AS body_snippet FROM pg_proc
WHERE proname IN ('is_super_admin', 'is_caregiver_for_license', 'find_patient_by_code')
ORDER BY proname;

-- ================================================================
-- SCRIPT 3 COMPLETE ✓  Next: Run 04_BOOTSTRAP_SUPER_ADMIN.sql
-- ================================================================
-- Expected results:
--   • 13 tables listed (push_subscriptions added in v2)
--   • All tables: rls_enabled = true
--   • profiles has 7 policies, all other tables have 5
--   • on_auth_user_created trigger listed
--   • 3 helper functions listed: find_patient_by_code, is_caregiver_for_license, is_super_admin
-- ================================================================

