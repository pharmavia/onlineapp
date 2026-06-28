-- ================================================================
-- PHARMAVIA DATABASE SETUP - SCRIPT 3 of 3
-- FINAL SETUP: EXTRA COLUMNS + VERIFICATION
-- ================================================================
-- Run this THIRD in Supabase SQL Editor (after 02_ENABLE_RLS_POLICIES.sql)
-- Safe to re-run.
-- ================================================================

-- ================================================================
-- ENSURE ALL PROFILE COLUMNS EXIST (idempotent additions)
-- ================================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS show_intro        BOOLEAN  DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS viewed_sections   TEXT[]   DEFAULT '{}';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS registration_status TEXT   DEFAULT 'active';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS subscription_status TEXT   DEFAULT 'inactive';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS loyalty_card_number TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS patient_code      TEXT     UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS streak            INTEGER  DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url        TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone             TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS tax_code          TEXT;
-- GDPR Art. 7: timestamp + version of privacy policy accepted at registration
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS consent_accepted_at    TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS privacy_policy_version TEXT DEFAULT '2026-06-28';

-- ================================================================
-- SECURE PATIENT-CODE LOOKUP FUNCTION (for existing installs)
-- Returns ONLY id + name — prevents full-profile enumeration.
-- ================================================================
CREATE OR REPLACE FUNCTION public.find_patient_by_code(p_code TEXT)
RETURNS TABLE(id UUID, name TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
    SELECT p.id, p.name
    FROM public.profiles p
    WHERE UPPER(TRIM(p.patient_code)) = UPPER(TRIM(p_code))
      AND p.status = 'active';
END;
$$;

-- Drop the old broad SELECT policy if it exists (replaced by the function above)
DROP POLICY IF EXISTS profiles_patient_code_lookup ON public.profiles;

-- Back-fill nulls so app code never has to handle them
UPDATE public.profiles SET viewed_sections   = '{}'     WHERE viewed_sections   IS NULL;
UPDATE public.profiles SET show_intro        = true     WHERE show_intro        IS NULL;
UPDATE public.profiles SET registration_status = 'active' WHERE registration_status IS NULL;
UPDATE public.profiles SET subscription_status = 'inactive' WHERE subscription_status IS NULL;

-- ================================================================
-- VERIFICATION QUERIES
-- Run these to confirm the setup is correct before testing the app.
-- ================================================================

-- 1. All tables
SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 2. RLS enabled on all tables (every row should show "true")
SELECT tablename, rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 3. Policy count per table (should show 4 policies per table)
SELECT tablename, COUNT(*) AS policy_count
FROM pg_policies
WHERE schemaname = 'public'
GROUP BY tablename
ORDER BY tablename;

-- 4. Trigger exists
SELECT trigger_name, event_object_table
FROM information_schema.triggers
WHERE trigger_name = 'on_auth_user_created';

-- ================================================================
-- SETUP COMPLETE ✓
-- ================================================================
-- Expected results:
--   • 12 tables listed
--   • All tables show rls_enabled = true
--   • Each table shows ~4 policies
--   • on_auth_user_created trigger exists on auth.users
--
-- Next step: Run 04_BOOTSTRAP_SUPER_ADMIN.sql
-- ================================================================
