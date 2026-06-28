-- ================================================================
-- PHARMAVIA - SCRIPT 7: DEFINITIVE SUPER ADMIN FIX
-- ================================================================
-- Run this in Supabase SQL Editor → New Query.
-- Safe to re-run. Supersedes scripts 5 & 6.
--
-- Root cause of the infinite recursion:
--   Any function that SELECTs from public.profiles, when called
--   from inside a profiles RLS policy, triggers PostgreSQL recursion
--   detection — even with SECURITY DEFINER.
--
-- Fix strategy:
--   1. Rewrite is_super_admin() to use auth.jwt() only (zero DB reads)
--   2. Rewrite the three profiles super-admin policies to inline
--      the JWT check directly (no function call on profiles at all)
--   3. All other tables keep calling is_super_admin() — safe because
--      those tables do NOT have a policy that queries themselves.
-- ================================================================

-- ----------------------------------------------------------------
-- 1. REPLACE is_super_admin() — JWT only, zero table reads
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'SUPER_ADMIN',
    false
  )
$$;

-- ----------------------------------------------------------------
-- 2. REBUILD profiles super-admin policies with inline JWT
--    (no function call → no recursion, ever)
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS profiles_super_admin_read   ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_update ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_delete ON public.profiles;

CREATE POLICY profiles_super_admin_read ON public.profiles
FOR SELECT USING (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'SUPER_ADMIN'
);

CREATE POLICY profiles_super_admin_update ON public.profiles
FOR UPDATE USING (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'SUPER_ADMIN'
);

CREATE POLICY profiles_super_admin_delete ON public.profiles
FOR DELETE USING (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'SUPER_ADMIN'
);

-- ----------------------------------------------------------------
-- 3. ENSURE SUPER_ADMIN auth metadata is set
--    (needed so the JWT issued at login carries app_metadata.role)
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
-- 4. ALSO ensure find_patient_by_code() exists (caregiver pairing)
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
-- 5. GDPR consent columns (idempotent)
-- ----------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS consent_accepted_at    TIMESTAMPTZ;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS privacy_policy_version TEXT DEFAULT '2026-06-28';

-- ----------------------------------------------------------------
-- 6. CLEAN UP old broad policy if still present
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS profiles_patient_code_lookup ON public.profiles;

-- ================================================================
-- VERIFICATION — paste each SELECT below separately if needed
-- ================================================================

-- A) Function body must mention 'app_metadata', NOT 'public.profiles'
SELECT proname, prosrc AS body FROM pg_proc WHERE proname = 'is_super_admin';

-- B) All profiles policies — super_admin ones must NOT call is_super_admin()
SELECT polname, pg_get_expr(polqual, polrelid) AS using_clause
FROM pg_policy
WHERE polrelid = 'public.profiles'::regclass
ORDER BY polname;

-- C) Admin user must have app_meta_role = SUPER_ADMIN
SELECT u.email,
       u.raw_app_meta_data ->> 'role' AS app_meta_role,
       p.role                          AS profile_role
FROM auth.users u
JOIN public.profiles p ON p.id = u.id
WHERE p.role = 'SUPER_ADMIN';
