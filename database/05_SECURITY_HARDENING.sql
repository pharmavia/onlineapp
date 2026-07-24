-- ================================================================
-- PHARMAVIA — SCRIPT 5: SECURITY HARDENING
-- Fixes from the post-audit security review.
-- Safe to re-run (DROP IF EXISTS + CREATE).
-- Run this AFTER 04_SECURITY_FIX.sql.
-- ================================================================

-- ----------------------------------------------------------------
-- FIX 1: handle_new_user trigger
-- Prevent self-registration with SUPER_ADMIN or PHARMACY_ADMIN roles.
-- Self-registering users may only obtain BASE_PATIENT, HUB_PATIENT,
-- or CAREGIVER. Admin roles are assigned server-side only.
-- ----------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE v_pharmacy_id UUID;
        v_role        TEXT;
BEGIN
  BEGIN v_pharmacy_id := (NEW.raw_user_meta_data->>'pharmacy_id')::UUID;
  EXCEPTION WHEN others THEN v_pharmacy_id := NULL; END;

  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'BASE_PATIENT');
  -- Clamp to safe roles — PHARMACY_ADMIN and SUPER_ADMIN are assigned
  -- only via server-side Edge Functions or direct admin SQL.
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
-- FIX 2: profiles_update RLS policy
-- Prevent users from escalating their own role to SUPER_ADMIN or
-- PHARMACY_ADMIN via the Supabase client API.
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS profiles_update ON public.profiles;
CREATE POLICY profiles_update ON public.profiles FOR UPDATE
  USING  (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role NOT IN ('SUPER_ADMIN', 'PHARMACY_ADMIN')
  );

-- FIX 2b: Allow existing PHARMACY_ADMINs to update their own profile
-- (name, phone, settings) without being blocked by the above WITH CHECK.
-- They are allowed to keep their PHARMACY_ADMIN role but cannot escalate
-- to SUPER_ADMIN.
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
-- Run these in the Supabase SQL Editor to confirm:
--
--   -- Should return 0 rows for BASE_PATIENT user:
--   UPDATE profiles SET role = 'SUPER_ADMIN' WHERE id = auth.uid();
--
--   -- Should succeed (just updates name) for PHARMACY_ADMIN user:
--   UPDATE profiles SET name = 'Test' WHERE id = auth.uid();
-- ----------------------------------------------------------------
