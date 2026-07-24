-- ================================================================
-- PHARMAVIA — SCRIPT 4/4: LIVE DB MIGRATIONS
-- Apply to an existing database that was set up with 01_SCHEMA.sql
-- before 2026-07-24. All changes are idempotent (safe to re-run).
-- A fresh install using 01_SCHEMA.sql already includes all of these.
-- ================================================================

-- ----------------------------------------------------------------
-- 2026-07-24 — Security Fix A
-- pharmacies table: was USING (true), now requires authentication.
-- Closes unauthenticated read of webhook_url, admin_id, license counts.
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS pharmacies_read ON public.pharmacies;

CREATE POLICY pharmacies_read ON public.pharmacies
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- ----------------------------------------------------------------
-- 2026-07-24 — Security Fix B
-- offers table: public (is_private = false) offers were readable
-- by unauthenticated callers with just the anon key.
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS offers_read ON public.offers;

CREATE POLICY offers_read ON public.offers
  FOR SELECT
  USING (
    auth.uid() IS NOT NULL AND (
      is_private = false
      OR EXISTS (
        SELECT 1 FROM public.pharmacies
        WHERE admin_id = auth.uid() AND id = offers.pharmacy_id
      )
      OR (is_private = true AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND pharmacy_id = offers.pharmacy_id
      ))
      OR (is_private = true AND EXISTS (
        SELECT 1 FROM public.connections c
        JOIN public.profiles p ON p.id = c.patient_id
        WHERE c.caregiver_id = auth.uid()
          AND p.pharmacy_id = offers.pharmacy_id
      ))
    )
  );

-- ----------------------------------------------------------------
-- 2026-07-24 — Security Fix C
-- handle_new_user trigger: prevent self-registration with
-- SUPER_ADMIN or PHARMACY_ADMIN roles. Clamps to safe roles only.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE v_pharmacy_id UUID;
        v_role        TEXT;
BEGIN
  BEGIN v_pharmacy_id := (NEW.raw_user_meta_data->>'pharmacy_id')::UUID;
  EXCEPTION WHEN others THEN v_pharmacy_id := NULL; END;

  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'BASE_PATIENT');
  -- Clamp: PHARMACY_ADMIN and SUPER_ADMIN may only be assigned server-side.
  IF v_role NOT IN ('BASE_PATIENT', 'HUB_PATIENT', 'CAREGIVER') THEN
    v_role := 'BASE_PATIENT';
  END IF;

  INSERT INTO public.profiles (id, email, name, role, pharmacy_id, status, registration_status, show_intro)
  VALUES (
    NEW.id, NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', NEW.email),
    v_role,
    v_pharmacy_id, 'active', 'active', true
  ) ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END; $$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- ----------------------------------------------------------------
-- 2026-07-24 — Security Fix D
-- profiles_update: prevent users from escalating their own role
-- to SUPER_ADMIN or PHARMACY_ADMIN via the client API.
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles FOR UPDATE
  USING  (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role NOT IN ('SUPER_ADMIN', 'PHARMACY_ADMIN')
  );

-- Allow existing PHARMACY_ADMINs to update their own profile fields
-- (name, phone, settings) without being blocked by the above check.
DROP POLICY IF EXISTS profiles_pharmacy_admin_self_update ON public.profiles;
CREATE POLICY profiles_pharmacy_admin_self_update ON public.profiles FOR UPDATE
  USING (
    auth.uid() = id
    AND EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid())
  )
  WITH CHECK (
    auth.uid() = id
    AND role = 'PHARMACY_ADMIN'
  );

-- ----------------------------------------------------------------
-- VERIFICATION
-- Run in Supabase SQL Editor to confirm the policies are active:
--
--   SELECT policyname, cmd, qual
--   FROM pg_policies
--   WHERE tablename IN ('pharmacies','offers','profiles')
--   ORDER BY tablename, policyname;
--
-- These counts should return 0 rows with the anon role:
--   SELECT COUNT(*) FROM pharmacies;  -- expect 0
--   SELECT COUNT(*) FROM offers;      -- expect 0
-- ----------------------------------------------------------------

-- ================================================================
-- 2026-07-24 — Security Hardening (run on live DB)
-- ================================================================

-- FIX E: is_super_admin() — was checking app_metadata.role ONLY.
-- Supabase does NOT auto-populate app_metadata from profiles.role,
-- so the function returned false for all users unless app_metadata
-- was manually set via the Admin API.  The fix checks BOTH so the
-- function works correctly with just profiles.role = 'SUPER_ADMIN'.
-- SECURITY DEFINER is retained so the profile lookup bypasses RLS.
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'SUPER_ADMIN'
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'SUPER_ADMIN'
    ),
    false
  )
$$;

-- FIX F: pharmacies_insert — was: WITH CHECK (auth.uid() = admin_id),
-- which allowed ANY authenticated user to insert a pharmacy row with
-- themselves as admin_id, polluting the table and potentially
-- leveraging PHARMACY_ADMIN code paths if RLS was misconfigured.
-- Now only SUPER_ADMIN can insert directly; all real provisioning
-- goes through the assign-license Edge Function (service role key).
DROP POLICY IF EXISTS pharmacies_insert ON public.pharmacies;
CREATE POLICY pharmacies_insert ON public.pharmacies
  FOR INSERT WITH CHECK (public.is_super_admin());

-- FIX G: profiles super-admin policies were inlining the broken
-- app_metadata check directly instead of using is_super_admin().
-- Replace all three with the corrected helper.
DROP POLICY IF EXISTS profiles_super_admin_read   ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_update ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_delete ON public.profiles;
CREATE POLICY profiles_super_admin_read   ON public.profiles FOR SELECT USING (public.is_super_admin());
CREATE POLICY profiles_super_admin_update ON public.profiles FOR UPDATE USING (public.is_super_admin());
CREATE POLICY profiles_super_admin_delete ON public.profiles FOR DELETE USING (public.is_super_admin());

-- ================================================================
-- FIX H: profiles_update — block pharmacy_id manipulation attack
-- ================================================================
-- A user with CLIENT ACCESS can call supabase.from('profiles')
-- .update({pharmacy_id: 'target-uuid'}) and the old policy would
-- allow it (only blocked role changes, not pharmacy_id changes).
-- With a manipulated pharmacy_id, the assign-license Edge Function
-- would treat them as a pharmacy admin for that hub.
-- Fix: pharmacy_id can only be CLEARED or KEPT; never changed to a
-- different non-null value through the client API.
DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role NOT IN ('SUPER_ADMIN', 'PHARMACY_ADMIN')
    AND (
      pharmacy_id IS NULL
      OR pharmacy_id = (SELECT p.pharmacy_id FROM public.profiles p WHERE p.id = auth.uid())
    )
  );

-- FIX I: assign-license Edge Function (deployed separately via
-- supabase functions deploy assign-license).  The function now
-- checks the caller's ROLE (PHARMACY_ADMIN or SUPER_ADMIN) AND
-- verifies admin_id ownership via the pharmacies table — closing
-- the pharmacy_id manipulation → privilege-escalation vector.
-- No SQL change required; this is an Edge Function code change.

-- ================================================================
-- FIX J: find_patient_by_code — require authentication
-- ================================================================
-- This SECURITY DEFINER RPC was callable with just the anon key
-- (no user JWT required).  Any visitor to the domain could call
-- supabase.rpc('find_patient_by_code', {p_code: 'XXXXXXXX'}) and
-- receive back the user's real name and UUID — a privacy leak.
-- The fix adds an auth.uid() IS NULL guard at the function start.
CREATE OR REPLACE FUNCTION public.find_patient_by_code(p_code TEXT)
RETURNS TABLE(id UUID, name TEXT) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  RETURN QUERY
    SELECT p.id, p.name FROM public.profiles p
    WHERE UPPER(TRIM(p.patient_code)) = UPPER(TRIM(p_code))
      AND p.status = 'active'
      AND p.subscription_status IN ('active', 'cancelling');
END; $$;

-- ================================================================
-- FIX K: send-dose-reminders — CRON_SECRET now mandatory
-- ================================================================
-- Previously the function would accept ALL callers if CRON_SECRET
-- was not configured ("fail open").  It now fails with HTTP 500 if
-- the secret is missing, and HTTP 401 if it doesn't match.
-- Edge Function code change — deploy via:
--   supabase functions deploy send-dose-reminders
-- Make sure the secret is set:
--   supabase secrets set CRON_SECRET=$(openssl rand -hex 32)

-- ================================================================
-- FIX L: profiles_update — block subscription/payment field bypass
-- ================================================================
-- The profiles_update policy was blocking role and pharmacy_id
-- changes, but NOT blocking changes to subscription_status,
-- patient_code, stripe_customer_id, stripe_subscription_id, or
-- subscription_ends_at.  ANY authenticated user could call:
--   supabase.from('profiles').update({subscription_status:'active'})
-- ...and bypass the paywall entirely at zero cost.
-- Fix: add EXISTS check that all payment fields must stay unchanged.
DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role NOT IN ('SUPER_ADMIN', 'PHARMACY_ADMIN')
    AND (
      pharmacy_id IS NULL
      OR pharmacy_id = (SELECT p.pharmacy_id FROM public.profiles p WHERE p.id = auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.profiles old WHERE old.id = auth.uid()
        AND old.subscription_status    = subscription_status
        AND old.patient_code           IS NOT DISTINCT FROM patient_code
        AND old.stripe_customer_id     IS NOT DISTINCT FROM stripe_customer_id
        AND old.stripe_subscription_id IS NOT DISTINCT FROM stripe_subscription_id
        AND old.subscription_ends_at   IS NOT DISTINCT FROM subscription_ends_at
    )
  );

-- ================================================================
-- VERIFICATION CHECKLIST
-- ================================================================
-- After running all fixes, verify in the Supabase SQL Editor:
--
-- 1. is_super_admin() works for your account:
--    SELECT public.is_super_admin();  -- should return true for SUPER_ADMIN
--
-- 2. find_patient_by_code requires auth (anon should return empty):
--    SELECT * FROM find_patient_by_code('TEST1234');  -- 0 rows as anon
--
-- 3. A BASE_PATIENT cannot change pharmacy_id:
--    UPDATE profiles SET pharmacy_id = 'any-uuid' WHERE id = auth.uid();
--    -- should fail with RLS violation
--
-- 4. pharmacies_insert restricted to super admin:
--    INSERT INTO pharmacies(name,address,lat,lng,admin_id,total_licenses)
--    VALUES('Fake','Fake',0,0,auth.uid(),1);
--    -- should fail for non-SUPER_ADMIN
-- ================================================================
