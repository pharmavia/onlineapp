-- ================================================================
-- PHARMAVIA - SCRIPT 8: FIX INFINITE RECURSION (ACTUAL ROOT CAUSE)
-- ================================================================
-- Run this in Supabase SQL Editor → New Query.
-- Safe to re-run. This is the REAL fix — supersedes scripts 5, 6, 7.
--
-- ROOT CAUSE (what scripts 5-7 missed):
--   The infinite recursion is NOT from profiles_super_admin policies.
--   It comes from this cross-table cycle:
--
--     profiles_read
--       → queries public.licenses (last OR clause, for pharmacy admins)
--       → triggers licenses_read evaluation
--       → licenses_read has: EXISTS (SELECT 1 FROM public.profiles WHERE ...)
--       → queries public.profiles again
--       → triggers profiles_read evaluation → CYCLE!
--
--   PostgreSQL detects this cycle at PLANNING time and throws:
--   "INFINITE RECURSION DETECTED IN POLICY FOR RELATION 'PROFILES'"
--
-- FIX: Rewrite licenses_read to never reference public.profiles:
--   - Patient check: use auth.jwt() ->> 'email' (JWT has the email, no DB read)
--   - Caregiver check: use is_caregiver_for_license() SECURITY DEFINER
--     function that joins auth.users (no RLS) instead of public.profiles
--
-- After this script the full dependency graph is cycle-free:
--   profiles → connections (no profiles) ✓
--   profiles → licenses  → pharmacies (no profiles) ✓
--                        → jwt email   (no DB)       ✓
--                        → is_caregiver_for_license → connections (no profiles) ✓
--                                                    → auth.users  (no RLS)     ✓
-- ================================================================

-- ----------------------------------------------------------------
-- 1. HELPER: caregiver-license check WITHOUT touching public.profiles
--    Reads auth.users (no RLS) to get patient email from patient_id.
--    SECURITY DEFINER runs as postgres (superuser) → can access auth.users.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_caregiver_for_license(p_patient_email TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1
    FROM public.connections c
    JOIN auth.users u ON u.id = c.patient_id
    WHERE c.caregiver_id = auth.uid()
      AND (c.permissions->>'manageRefills')::boolean = true
      AND LOWER(TRIM(u.email)) = LOWER(TRIM(p_patient_email))
  );
END;
$$;

-- ----------------------------------------------------------------
-- 2. REBUILD licenses_read — zero references to public.profiles
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS licenses_read ON public.licenses;

CREATE POLICY licenses_read ON public.licenses
FOR SELECT USING (
  -- Pharmacy admin sees all licenses for their pharmacy
  EXISTS (
    SELECT 1 FROM public.pharmacies
    WHERE admin_id = auth.uid() AND id = licenses.pharmacy_id
  )
  -- Patient sees their own license: compare against JWT email (no profiles read!)
  OR LOWER(TRIM(licenses.patient_email)) = LOWER(TRIM(auth.jwt() ->> 'email'))
  -- Caregiver with manageRefills permission (via auth.users, not profiles)
  OR public.is_caregiver_for_license(licenses.patient_email)
  -- Super admin sees all (consistent with other tables)
  OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'SUPER_ADMIN'
);

-- ----------------------------------------------------------------
-- 3. ALSO ensure is_super_admin() uses JWT (scripts 5-7 may not have run)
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
-- 4. ENSURE profiles super-admin policies use inline JWT (not function)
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
-- 5. ENSURE SUPER_ADMIN auth metadata is set on the admin user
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
-- 6. GDPR consent columns (idempotent)
-- ----------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS consent_accepted_at    TIMESTAMPTZ;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS privacy_policy_version TEXT DEFAULT '2026-06-28';

-- ----------------------------------------------------------------
-- 7. CLEAN UP old policy if still present
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS profiles_patient_code_lookup ON public.profiles;

-- ================================================================
-- VERIFICATION — run each SELECT separately
-- ================================================================

-- A) licenses_read should NOT contain 'public.profiles'
SELECT polname, pg_get_expr(polqual, polrelid) AS using_clause
FROM pg_policy
WHERE polrelid = 'public.licenses'::regclass
  AND polname = 'licenses_read';

-- B) profiles policies — super_admin ones use jwt(), read policy uses connections/licenses
SELECT polname, pg_get_expr(polqual, polrelid) AS using_clause
FROM pg_policy
WHERE polrelid = 'public.profiles'::regclass
ORDER BY polname;

-- C) is_super_admin() body must say 'app_metadata', NOT 'public.profiles'
SELECT proname, prosrc AS body FROM pg_proc WHERE proname = 'is_super_admin';

-- D) Admin user must have app_meta_role = SUPER_ADMIN
SELECT u.email,
       u.raw_app_meta_data ->> 'role' AS app_meta_role,
       p.role                          AS profile_role
FROM auth.users u
JOIN public.profiles p ON p.id = u.id
WHERE p.role = 'SUPER_ADMIN';
