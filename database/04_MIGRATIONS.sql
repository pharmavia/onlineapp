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
