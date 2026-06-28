-- ================================================================
-- PHARMAVIA - SCRIPT 6: FIX SUPER ADMIN LOGIN
-- ================================================================
-- Run this on your EXISTING database to fix the
-- "INFINITE RECURSION DETECTED IN POLICY FOR RELATION profiles"
-- error that blocks admin login.
--
-- Safe to re-run. Idempotent.
-- ================================================================

-- ----------------------------------------------------------------
-- 1. FIX is_super_admin() — read auth.users instead of profiles
-- ----------------------------------------------------------------
-- Root cause: the old version queried public.profiles inside an
-- RLS policy that guards public.profiles → PostgreSQL recursion.
-- New version reads auth.users (no RLS on that table), which
-- breaks the cycle.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth, public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = auth.uid()
    AND (
      raw_app_meta_data->>'role' = 'SUPER_ADMIN'
      OR raw_user_meta_data->>'role'  = 'SUPER_ADMIN'
    )
  );
END;
$$;

-- ----------------------------------------------------------------
-- 2. BACKFILL — tag all existing SUPER_ADMIN users in auth metadata
-- ----------------------------------------------------------------
-- Without this, is_super_admin() returns false for existing admins.
-- ----------------------------------------------------------------
UPDATE auth.users
SET raw_app_meta_data = jsonb_set(
  COALESCE(raw_app_meta_data, '{}'::jsonb),
  '{role}',
  '"SUPER_ADMIN"'::jsonb
)
WHERE id IN (
  SELECT id FROM public.profiles WHERE role = 'SUPER_ADMIN'
);

-- ----------------------------------------------------------------
-- 3. CREATE find_patient_by_code() — needed for caregiver pairing
-- ----------------------------------------------------------------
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

-- ----------------------------------------------------------------
-- 4. ADD GDPR consent columns (if not yet present)
-- ----------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS consent_accepted_at    TIMESTAMPTZ;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS privacy_policy_version TEXT DEFAULT '2026-06-28';

-- ----------------------------------------------------------------
-- 5. CLEAN UP — drop old broad patient-code policy if still present
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS profiles_patient_code_lookup ON public.profiles;

-- ----------------------------------------------------------------
-- 6. VERIFY — run this to confirm the fix worked
-- ----------------------------------------------------------------
SELECT
  'is_super_admin() fixed'         AS check_name,
  proname                           AS function_name,
  prosecdef                         AS security_definer
FROM pg_proc
WHERE proname = 'is_super_admin' AND pronamespace = 'public'::regnamespace;

SELECT
  'SUPER_ADMIN auth metadata'       AS check_name,
  u.email,
  u.raw_app_meta_data->>'role'      AS app_meta_role,
  p.role                            AS profile_role
FROM auth.users u
JOIN public.profiles p ON p.id = u.id
WHERE p.role = 'SUPER_ADMIN';
