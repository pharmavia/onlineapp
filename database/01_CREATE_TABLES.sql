-- ================================================================
-- PHARMAVIA DATABASE SETUP - SCRIPT 1 of 4
-- CREATE ALL TABLES, INDEXES, FUNCTIONS, AND SIGNUP TRIGGER
-- ================================================================
-- Run FIRST in Supabase SQL Editor → New Query
-- Safe to re-run (uses CREATE TABLE IF NOT EXISTS / CREATE OR REPLACE)
-- ================================================================

-- ================================================================
-- 1. PROFILES TABLE (User Accounts)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  tax_code TEXT,
  role TEXT NOT NULL DEFAULT 'BASE_PATIENT',
  status TEXT DEFAULT 'active',
  registration_status TEXT DEFAULT 'active',
  subscription_status TEXT DEFAULT 'inactive',
  patient_code TEXT UNIQUE,
  streak INTEGER DEFAULT 0,
  pharmacy_id UUID,
  avatar_url TEXT,
  show_intro BOOLEAN DEFAULT true,
  viewed_sections TEXT[] DEFAULT '{}',
  loyalty_card_number TEXT,
  -- Patient's default delivery address for hub pharmacy orders
  delivery_address TEXT,
  -- GDPR Art. 7: record when and which version of privacy policy was accepted
  consent_accepted_at TIMESTAMPTZ,
  privacy_policy_version TEXT DEFAULT '2026-06-28',
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- 2. MEDICATIONS TABLE (Patient Medications)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.medications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  dosage TEXT NOT NULL,
  instructions TEXT,
  frequency TEXT NOT NULL,
  times TEXT[] NOT NULL,
  days TEXT[],
  remaining_doses INTEGER DEFAULT 0,
  total_doses INTEGER DEFAULT 0,
  low_stock_threshold INTEGER DEFAULT 5,
  is_archived BOOLEAN DEFAULT false,
  added_by UUID,
  preferred_pharmacy_id UUID,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- 3. DOSES TABLE (Scheduled/Taken Doses)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.doses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  medication_id UUID NOT NULL REFERENCES public.medications(id) ON DELETE CASCADE,
  medication_name TEXT NOT NULL,
  dosage TEXT NOT NULL,
  time TEXT NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'SCHEDULED',
  snooze_count INTEGER DEFAULT 0,
  last_snooze_time BIGINT,
  taken_by UUID,
  taken_at BIGINT,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- 4. VITALS TABLE (Blood Pressure, Glucose, Weight, Temp)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.vitals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  value NUMERIC NOT NULL,
  unit TEXT NOT NULL,
  timestamp BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- 5. CONNECTIONS TABLE (Caregiver-Patient Relationships)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.connections (
  caregiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  caregiver_name TEXT NOT NULL,
  patient_name TEXT NOT NULL,
  relationship TEXT,
  permissions JSONB DEFAULT '{"view": true, "confirm": false, "edit": false, "canAdd": false, "manageRefills": false, "notify": false}'::jsonb,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now(),
  PRIMARY KEY (caregiver_id, patient_id)
);

-- ================================================================
-- 6. CAREGIVER_REQUESTS TABLE (Pending Connection Requests)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.caregiver_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  caregiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  caregiver_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  permissions JSONB DEFAULT '{"view": true, "confirm": false, "edit": false, "canAdd": false, "manageRefills": false, "notify": false}'::jsonb,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- 7. PHARMACIES TABLE (Pharmacy Profiles)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.pharmacies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  website TEXT,
  opening_hours TEXT,
  lat NUMERIC NOT NULL,
  lng NUMERIC NOT NULL,
  total_licenses INTEGER DEFAULT 0,
  used_licenses INTEGER DEFAULT 0,
  status TEXT DEFAULT 'active',
  is_archived BOOLEAN DEFAULT false,
  webhook_url TEXT,
  supports_delivery BOOLEAN NOT NULL DEFAULT false,
  delivery_radius SMALLINT NOT NULL DEFAULT 5,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- 8. LICENSES TABLE (Patient Licenses at Pharmacies)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.licenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id UUID NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  patient_email TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- 9. OFFERS TABLE (Pharmacy Offers/Promotions)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id UUID NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  image_url TEXT,
  external_link TEXT,
  timestamp BIGINT NOT NULL,
  is_private BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- 10. REFILL_REQUESTS TABLE (Medication Refill Requests)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.refill_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_name TEXT NOT NULL,
  pharmacy_id UUID NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  medication_id UUID,
  medication_name TEXT NOT NULL,
  dosage TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  fulfillment_type TEXT NOT NULL DEFAULT 'PICKUP',
  delivery_address TEXT,
  delivery_notes TEXT,
  timestamp BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- 11. HUB_REQUESTS TABLE (Pharmacy Hub Access Requests)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.hub_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_name TEXT NOT NULL,
  patient_email TEXT NOT NULL,
  pharmacy_id UUID NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- 12. USER_NOTIFICATIONS TABLE (System Notifications)
-- ================================================================
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'system',
  read BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT now()
);

-- ================================================================
-- PERFORMANCE INDEXES
-- ================================================================
CREATE INDEX IF NOT EXISTS idx_medications_patient_id ON public.medications(patient_id);
CREATE INDEX IF NOT EXISTS idx_doses_patient_id ON public.doses(patient_id);
CREATE INDEX IF NOT EXISTS idx_doses_medication_id ON public.doses(medication_id);
CREATE INDEX IF NOT EXISTS idx_doses_date ON public.doses(date);
CREATE INDEX IF NOT EXISTS idx_vitals_patient_id ON public.vitals(patient_id);
CREATE INDEX IF NOT EXISTS idx_connections_caregiver_id ON public.connections(caregiver_id);
CREATE INDEX IF NOT EXISTS idx_connections_patient_id ON public.connections(patient_id);
CREATE INDEX IF NOT EXISTS idx_caregiver_requests_patient_id ON public.caregiver_requests(patient_id);
CREATE INDEX IF NOT EXISTS idx_caregiver_requests_caregiver_id ON public.caregiver_requests(caregiver_id);
CREATE INDEX IF NOT EXISTS idx_pharmacies_admin_id ON public.pharmacies(admin_id);
CREATE INDEX IF NOT EXISTS idx_licenses_pharmacy_id ON public.licenses(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_licenses_patient_email ON public.licenses(patient_email);
CREATE INDEX IF NOT EXISTS idx_offers_pharmacy_id ON public.offers(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_refill_requests_patient_id ON public.refill_requests(patient_id);
CREATE INDEX IF NOT EXISTS idx_refill_requests_pharmacy_id ON public.refill_requests(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_refill_requests_fulfillment ON public.refill_requests(pharmacy_id, fulfillment_type) WHERE status IN ('PENDING', 'READY');
CREATE INDEX IF NOT EXISTS idx_hub_requests_patient_id ON public.hub_requests(patient_id);
CREATE INDEX IF NOT EXISTS idx_hub_requests_pharmacy_id ON public.hub_requests(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user_id ON public.user_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- ================================================================
-- 13. PUSH_SUBSCRIPTIONS TABLE (Web Push / PWA Notifications)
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

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON public.push_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- ================================================================
-- HELPER FUNCTIONS (SECURITY DEFINER — bypasses RLS safely)
-- ================================================================
-- Caregiver-license access check: reads auth.users (no RLS, no cycle)
-- instead of public.profiles to avoid the profiles→licenses→profiles cycle.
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

-- Returns TRUE when the calling user has role SUPER_ADMIN.
--
-- Uses auth.jwt() ONLY — zero table reads.
-- Reading public.profiles here (even with SECURITY DEFINER) would
-- cause "infinite recursion detected in policy for relation profiles"
-- because this function is invoked from inside a profiles RLS policy.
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

-- find_patient_by_code: used by caregivers to pair with a patient.
-- Returns ONLY id + name — never exposes PII like phone/taxCode.
-- SECURITY DEFINER bypasses RLS so no broad profiles_select policy is needed.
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

-- ================================================================
-- AUTO-CREATE PROFILE ON AUTH USER SIGNUP
-- Copies role AND pharmacy_id from signup metadata so that
-- PHARMACY_ADMIN users are linked to their pharmacy immediately.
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ================================================================
-- SCRIPT 1 COMPLETE ✓  Next: Run 02_ENABLE_RLS_POLICIES.sql
-- ================================================================
