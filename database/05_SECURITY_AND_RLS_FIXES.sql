-- ================================================================
-- PHARMAVIA - SCRIPT 5: SECURITY HARDENING & RLS FIXES
-- ================================================================
-- ⚠️  EXISTING INSTALLS ONLY: Run this on databases created before
--     2026-06-28. For fresh setups, scripts 01–03 already include
--     all these fixes — do NOT run this script on a new database.
-- Safe to re-run: all policies are dropped before recreating.
--
-- FIXES (now consolidated into 01_CREATE_TABLES.sql + 02_ENABLE_RLS_POLICIES.sql):
--   1. SUPER_ADMIN bypass for all tables (admin dashboard was seeing 0 data)
--   2. Patient code lookup policy (caregiver pairing was always failing)
--   3. Pharmacy admin can update licensed patient profiles (hub approval/revoke was failing)
--   4. handle_new_user trigger now copies pharmacy_id from signup metadata
-- ================================================================

-- ================================================================
-- HELPER FUNCTIONS (SECURITY DEFINER bypasses RLS safely)
-- Using SECURITY DEFINER means the function runs as the DB owner,
-- so it can read profiles without triggering the RLS on profiles —
-- which would cause infinite recursion if we used a plain subquery.
-- ================================================================

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'SUPER_ADMIN'
  );
END;
$$;

-- ================================================================
-- UPDATE TRIGGER: also copy pharmacy_id from signup metadata
-- (Needed for createPharmacy flow — admin signs up a PHARMACY_ADMIN
--  user with pharmacy_id in metadata, trigger must persist it.)
-- ================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  v_pharmacy_id UUID;
BEGIN
  -- Safely parse optional pharmacy_id from metadata
  BEGIN
    v_pharmacy_id := (NEW.raw_user_meta_data->>'pharmacy_id')::UUID;
  EXCEPTION WHEN others THEN
    v_pharmacy_id := NULL;
  END;

  INSERT INTO public.profiles (id, email, name, role, pharmacy_id, status, registration_status, show_intro)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.email),
    COALESCE(NEW.raw_user_meta_data->>'role', 'BASE_PATIENT'),
    v_pharmacy_id,
    'active',
    'active',
    true
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Re-attach trigger (idempotent)
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ================================================================
-- DROP OLD POLICIES BEING REPLACED (safe re-run)
-- ================================================================
DROP POLICY IF EXISTS profiles_super_admin_read   ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_update ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_delete ON public.profiles;
DROP POLICY IF EXISTS profiles_patient_code_lookup ON public.profiles;
DROP POLICY IF EXISTS profiles_pharmacy_admin_update ON public.profiles;

DROP POLICY IF EXISTS medications_super_admin     ON public.medications;
DROP POLICY IF EXISTS doses_super_admin           ON public.doses;
DROP POLICY IF EXISTS vitals_super_admin          ON public.vitals;
DROP POLICY IF EXISTS pharmacies_super_admin      ON public.pharmacies;
DROP POLICY IF EXISTS licenses_super_admin        ON public.licenses;
DROP POLICY IF EXISTS offers_super_admin          ON public.offers;
DROP POLICY IF EXISTS refill_requests_super_admin ON public.refill_requests;
DROP POLICY IF EXISTS hub_requests_super_admin    ON public.hub_requests;
DROP POLICY IF EXISTS caregiver_requests_super_admin ON public.caregiver_requests;
DROP POLICY IF EXISTS connections_super_admin     ON public.connections;
DROP POLICY IF EXISTS user_notifications_super_admin ON public.user_notifications;

-- ================================================================
-- PROFILES — ADDITIONAL POLICIES
-- ================================================================

-- SUPER_ADMIN: read ALL profiles (admin dashboard user list)
CREATE POLICY profiles_super_admin_read ON public.profiles
FOR SELECT USING (public.is_super_admin());

-- SUPER_ADMIN: update ANY profile (suspend user, change role)
CREATE POLICY profiles_super_admin_update ON public.profiles
FOR UPDATE USING (public.is_super_admin());

-- SUPER_ADMIN: delete ANY profile (admin user management)
CREATE POLICY profiles_super_admin_delete ON public.profiles
FOR DELETE USING (public.is_super_admin());

-- Patient code lookup: any authenticated user can find a profile by its patient_code.
-- This is required for the caregiver pairing flow. The patient intentionally
-- generates and shares their patient_code to be discoverable.
CREATE POLICY profiles_patient_code_lookup ON public.profiles
FOR SELECT USING (
  auth.uid() IS NOT NULL
  AND patient_code IS NOT NULL
);

-- Pharmacy admin can update role/pharmacy_id for their licensed patients.
-- Required for approveHubAccess (sets role=HUB_PATIENT, pharmacy_id=...)
-- and revokeLicense (resets role=BASE_PATIENT, pharmacy_id=null).
CREATE POLICY profiles_pharmacy_admin_update ON public.profiles
FOR UPDATE USING (
  EXISTS (
    SELECT 1
    FROM public.licenses l
    JOIN public.pharmacies p ON l.pharmacy_id = p.id
    WHERE p.admin_id = auth.uid()
      AND LOWER(TRIM(l.patient_email)) = LOWER(TRIM(profiles.email))
  )
);

-- ================================================================
-- ALL OTHER TABLES — SUPER_ADMIN FULL ACCESS
-- ================================================================

CREATE POLICY medications_super_admin ON public.medications
FOR ALL USING (public.is_super_admin());

CREATE POLICY doses_super_admin ON public.doses
FOR ALL USING (public.is_super_admin());

CREATE POLICY vitals_super_admin ON public.vitals
FOR ALL USING (public.is_super_admin());

CREATE POLICY pharmacies_super_admin ON public.pharmacies
FOR ALL USING (public.is_super_admin());

CREATE POLICY licenses_super_admin ON public.licenses
FOR ALL USING (public.is_super_admin());

CREATE POLICY offers_super_admin ON public.offers
FOR ALL USING (public.is_super_admin());

CREATE POLICY refill_requests_super_admin ON public.refill_requests
FOR ALL USING (public.is_super_admin());

CREATE POLICY hub_requests_super_admin ON public.hub_requests
FOR ALL USING (public.is_super_admin());

CREATE POLICY caregiver_requests_super_admin ON public.caregiver_requests
FOR ALL USING (public.is_super_admin());

CREATE POLICY connections_super_admin ON public.connections
FOR ALL USING (public.is_super_admin());

CREATE POLICY user_notifications_super_admin ON public.user_notifications
FOR ALL USING (public.is_super_admin());

-- ================================================================
-- VERIFICATION — run after applying to confirm correctness
-- ================================================================

-- 1. Confirm the helper function exists
SELECT routine_name, security_type
FROM information_schema.routines
WHERE routine_schema = 'public' AND routine_name = 'is_super_admin';

-- 2. Confirm updated policy counts (profiles should have ~9, others ~5)
SELECT tablename, COUNT(*) AS policy_count
FROM pg_policies
WHERE schemaname = 'public'
GROUP BY tablename
ORDER BY tablename;

-- 3. Confirm trigger was updated
SELECT trigger_name, event_object_table, action_statement
FROM information_schema.triggers
WHERE trigger_name = 'on_auth_user_created';

-- ================================================================
-- SCRIPT 5 COMPLETE ✓
-- ================================================================
-- Expected:
--   • is_super_admin function exists with security_type = DEFINER
--   • profiles: ~9 policies, all other tables: ~5 policies
--   • on_auth_user_created trigger still attached to auth.users
-- ================================================================
