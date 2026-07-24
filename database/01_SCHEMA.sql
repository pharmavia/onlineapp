-- ================================================================
-- PHARMAVIA — SCRIPT 1/3: COMPLETE SCHEMA
-- All tables, indexes, functions, triggers, RLS policies.
-- Safe to re-run (IF NOT EXISTS + DROP POLICY IF EXISTS).
-- ================================================================

-- ================================================================
-- TABLES
-- ================================================================

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
  id                      UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email                   TEXT UNIQUE NOT NULL,
  name                    TEXT NOT NULL,
  phone                   TEXT,
  tax_code                TEXT,
  role                    TEXT NOT NULL DEFAULT 'BASE_PATIENT',
  status                  TEXT DEFAULT 'active',
  registration_status     TEXT DEFAULT 'active',
  subscription_status     TEXT DEFAULT 'inactive',
  patient_code            TEXT UNIQUE,
  streak                  INTEGER DEFAULT 0,
  pharmacy_id             UUID,
  avatar_url              TEXT,
  show_intro              BOOLEAN DEFAULT true,
  viewed_sections         TEXT[] DEFAULT '{}',
  loyalty_card_number     TEXT,
  delivery_address        TEXT,
  consent_accepted_at     TIMESTAMPTZ,
  privacy_policy_version  TEXT DEFAULT '2026-06-28',
  notify_hub_posts        BOOLEAN DEFAULT true,
  stripe_customer_id      TEXT UNIQUE,
  stripe_subscription_id  TEXT UNIQUE,
  subscription_ends_at    TIMESTAMPTZ,
  created_at              TIMESTAMP DEFAULT now(),
  updated_at              TIMESTAMP DEFAULT now()
);

-- 2. MEDICATIONS
CREATE TABLE IF NOT EXISTS public.medications (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id              UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name                    TEXT NOT NULL,
  dosage                  TEXT NOT NULL,
  instructions            TEXT,
  frequency               TEXT NOT NULL,
  times                   TEXT[] NOT NULL,
  days                    TEXT[],
  remaining_doses         NUMERIC NOT NULL DEFAULT 0,
  total_doses             NUMERIC NOT NULL DEFAULT 0,
  low_stock_threshold     NUMERIC NOT NULL DEFAULT 5,
  is_archived             BOOLEAN DEFAULT false,
  added_by                UUID,
  preferred_pharmacy_id   UUID,
  -- How many minutes before the scheduled time to send the reminder (0 = exact time)
  reminder_minutes_before INT NOT NULL DEFAULT 0,
  created_at              TIMESTAMP DEFAULT now(),
  updated_at              TIMESTAMP DEFAULT now()
);

-- 3. DOSES
CREATE TABLE IF NOT EXISTS public.doses (
  id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id              UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  medication_id           UUID NOT NULL REFERENCES public.medications(id) ON DELETE CASCADE,
  medication_name         TEXT NOT NULL,
  dosage                  TEXT NOT NULL,
  time                    TEXT NOT NULL,
  date                    TEXT NOT NULL,
  status                  TEXT NOT NULL DEFAULT 'SCHEDULED',
  taken_by                UUID,
  taken_at                BIGINT,
  -- Set true once the exact-time notification has been sent for this dose
  reminder_sent           BOOLEAN NOT NULL DEFAULT false,
  -- Set true once the optional advance-reminder notification has been sent
  advance_reminder_sent   BOOLEAN NOT NULL DEFAULT false,
  -- Snapshot of the reminder lead-time at dose-generation time (0 = no advance reminder)
  reminder_minutes_before INT     NOT NULL DEFAULT 0,
  -- Who receives the dose reminder push (always the patient)
  notify_user_id          UUID    REFERENCES public.profiles(id),
  -- Set true once caregivers have been alerted about this missed dose
  caregiver_notified      BOOLEAN NOT NULL DEFAULT false,
  created_at              TIMESTAMP DEFAULT now(),
  updated_at              TIMESTAMP DEFAULT now()
);

-- 4. VITALS
CREATE TABLE IF NOT EXISTS public.vitals (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  value      NUMERIC NOT NULL,
  unit       TEXT NOT NULL,
  timestamp  BIGINT NOT NULL,
  created_at TIMESTAMP DEFAULT now()
);

-- 5. CONNECTIONS (Caregiver-Patient)
CREATE TABLE IF NOT EXISTS public.connections (
  caregiver_id                    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_id                      UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  caregiver_name                  TEXT NOT NULL,
  patient_name                    TEXT NOT NULL,
  relationship                    TEXT,
  permissions                     JSONB DEFAULT '{"view":true,"confirm":false,"edit":false,"canAdd":false,"manageRefills":false,"notify":false}'::jsonb,
  -- Minutes after the dose time before caregiver is notified of a missed dose
  caregiver_missed_delay_minutes  INT NOT NULL DEFAULT 10,
  created_at                      TIMESTAMP DEFAULT now(),
  updated_at                      TIMESTAMP DEFAULT now(),
  PRIMARY KEY (caregiver_id, patient_id)
);

-- 6. CAREGIVER_REQUESTS
CREATE TABLE IF NOT EXISTS public.caregiver_requests (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  caregiver_id   UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  caregiver_name TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'pending',
  permissions    JSONB DEFAULT '{"view":true,"confirm":false,"edit":false,"canAdd":false,"manageRefills":false,"notify":false}'::jsonb,
  created_at     TIMESTAMP DEFAULT now(),
  updated_at     TIMESTAMP DEFAULT now()
);

-- 7. PHARMACIES
CREATE TABLE IF NOT EXISTS public.pharmacies (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id          UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  address           TEXT NOT NULL,
  phone             TEXT NOT NULL,
  website           TEXT,
  opening_hours     TEXT,
  lat               NUMERIC NOT NULL,
  lng               NUMERIC NOT NULL,
  total_licenses    INTEGER DEFAULT 0,
  used_licenses     INTEGER DEFAULT 0,
  status            TEXT DEFAULT 'active',
  is_archived       BOOLEAN DEFAULT false,
  webhook_url       TEXT,
  supports_delivery BOOLEAN NOT NULL DEFAULT false,
  delivery_radius   SMALLINT NOT NULL DEFAULT 5,
  created_at        TIMESTAMP DEFAULT now(),
  updated_at        TIMESTAMP DEFAULT now()
);

-- 8. LICENSES
CREATE TABLE IF NOT EXISTS public.licenses (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id   UUID NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  patient_email TEXT NOT NULL,
  created_at    TIMESTAMP DEFAULT now()
);

-- 9. OFFERS
CREATE TABLE IF NOT EXISTS public.offers (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pharmacy_id  UUID NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  title        TEXT NOT NULL,
  description  TEXT NOT NULL,
  image_url    TEXT,
  external_link TEXT,
  timestamp    BIGINT NOT NULL,
  is_private   BOOLEAN DEFAULT false,
  image_fit    TEXT DEFAULT 'cover',
  image_crop_y INTEGER DEFAULT 50,
  created_at   TIMESTAMP DEFAULT now()
);

-- 10. REFILL_REQUESTS
CREATE TABLE IF NOT EXISTS public.refill_requests (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id       UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_name     TEXT NOT NULL,
  pharmacy_id      UUID NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  medication_id    UUID,
  medication_name  TEXT NOT NULL,
  dosage           TEXT,
  status           TEXT NOT NULL DEFAULT 'PENDING',
  fulfillment_type TEXT NOT NULL DEFAULT 'PICKUP',
  delivery_address TEXT,
  delivery_notes   TEXT,
  timestamp        BIGINT NOT NULL,
  created_at       TIMESTAMP DEFAULT now(),
  updated_at       TIMESTAMP DEFAULT now()
);

-- 11. HUB_REQUESTS
CREATE TABLE IF NOT EXISTS public.hub_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  patient_name  TEXT NOT NULL,
  patient_email TEXT NOT NULL,
  pharmacy_id   UUID NOT NULL REFERENCES public.pharmacies(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'pending',
  created_at    TIMESTAMP DEFAULT now(),
  updated_at    TIMESTAMP DEFAULT now()
);

-- 12. USER_NOTIFICATIONS (in-app bell alerts)
CREATE TABLE IF NOT EXISTS public.user_notifications (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  message    TEXT NOT NULL,
  type       TEXT NOT NULL DEFAULT 'system',
  read       BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT now()
);

-- 13. PUSH_SUBSCRIPTIONS (Web Push endpoints)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL,
  p256dh     TEXT,
  auth       TEXT,
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE(user_id, endpoint)
);

-- 14. SUBSCRIPTION_EVENTS (Stripe webhook audit log)
CREATE TABLE IF NOT EXISTS public.subscription_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_event_id TEXT UNIQUE NOT NULL,
  user_id         UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type      TEXT NOT NULL,
  status          TEXT,
  amount_cents    INTEGER,
  currency        TEXT DEFAULT 'eur',
  raw_payload     JSONB,
  processed_at    TIMESTAMPTZ DEFAULT now()
);

-- ================================================================
-- INDEXES
-- ================================================================
CREATE INDEX IF NOT EXISTS idx_medications_patient_id        ON public.medications(patient_id);
CREATE INDEX IF NOT EXISTS idx_doses_patient_id              ON public.doses(patient_id);
CREATE INDEX IF NOT EXISTS idx_doses_medication_id           ON public.doses(medication_id);
CREATE INDEX IF NOT EXISTS idx_doses_date                    ON public.doses(date);
CREATE INDEX IF NOT EXISTS idx_doses_reminder_pending        ON public.doses(date, time, patient_id) WHERE status = 'SCHEDULED' AND reminder_sent = false;
CREATE INDEX IF NOT EXISTS idx_doses_advance_reminder_pending ON public.doses(date, time, patient_id) WHERE status = 'SCHEDULED' AND advance_reminder_sent = false AND reminder_minutes_before > 0;
-- Migration for existing installations: add advance_reminder_sent if not present
ALTER TABLE public.doses ADD COLUMN IF NOT EXISTS advance_reminder_sent BOOLEAN NOT NULL DEFAULT false;
-- For doses that had their advance reminder sent under the old single-flag scheme,
-- reset reminder_sent so they still receive the new mandatory exact-time notification,
-- and mark advance_reminder_sent so the advance push doesn't fire again.
UPDATE public.doses
  SET reminder_sent = false, advance_reminder_sent = true
  WHERE status = 'SCHEDULED'
    AND reminder_minutes_before > 0
    AND reminder_sent = true
    AND date >= to_char(CURRENT_DATE, 'YYYY-MM-DD');
CREATE INDEX IF NOT EXISTS idx_doses_notify_user             ON public.doses(notify_user_id) WHERE status = 'SCHEDULED';
CREATE INDEX IF NOT EXISTS idx_vitals_patient_id             ON public.vitals(patient_id);
CREATE INDEX IF NOT EXISTS idx_connections_caregiver_id      ON public.connections(caregiver_id);
CREATE INDEX IF NOT EXISTS idx_connections_patient_id        ON public.connections(patient_id);
CREATE INDEX IF NOT EXISTS idx_caregiver_requests_patient_id ON public.caregiver_requests(patient_id);
CREATE INDEX IF NOT EXISTS idx_caregiver_requests_caregiver_id ON public.caregiver_requests(caregiver_id);
CREATE INDEX IF NOT EXISTS idx_pharmacies_admin_id           ON public.pharmacies(admin_id);
CREATE INDEX IF NOT EXISTS idx_licenses_pharmacy_id          ON public.licenses(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_licenses_patient_email        ON public.licenses(patient_email);
CREATE INDEX IF NOT EXISTS idx_offers_pharmacy_id            ON public.offers(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_refill_requests_patient_id    ON public.refill_requests(patient_id);
CREATE INDEX IF NOT EXISTS idx_refill_requests_pharmacy_id   ON public.refill_requests(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_refill_requests_fulfillment   ON public.refill_requests(pharmacy_id, fulfillment_type) WHERE status IN ('PENDING', 'READY');
CREATE INDEX IF NOT EXISTS idx_hub_requests_patient_id       ON public.hub_requests(patient_id);
CREATE INDEX IF NOT EXISTS idx_hub_requests_pharmacy_id      ON public.hub_requests(pharmacy_id);
CREATE INDEX IF NOT EXISTS idx_user_notifications_user_id    ON public.user_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id    ON public.push_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_email                ON public.profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_role                 ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_stripe_customer      ON public.profiles(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_stripe_sub           ON public.profiles(stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sub_events_user               ON public.subscription_events(user_id);
CREATE INDEX IF NOT EXISTS idx_sub_events_type               ON public.subscription_events(event_type);
CREATE INDEX IF NOT EXISTS idx_sub_events_stripe             ON public.subscription_events(stripe_event_id);

-- ================================================================
-- HELPER FUNCTIONS
-- ================================================================
CREATE OR REPLACE FUNCTION public.is_caregiver_for_license(p_patient_email TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.connections c JOIN auth.users u ON u.id = c.patient_id
    WHERE c.caregiver_id = auth.uid()
      AND (c.permissions->>'manageRefills')::boolean = true
      AND LOWER(TRIM(u.email)) = LOWER(TRIM(p_patient_email))
  );
END; $$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  -- Check both app_metadata (if manually set via Supabase Admin API) and the
  -- profiles.role column (set by the admin dashboard or handle_new_user trigger).
  -- Using SECURITY DEFINER so we can read profiles without RLS restrictions.
  SELECT COALESCE(
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'SUPER_ADMIN'
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'SUPER_ADMIN'
    ),
    false
  )
$$;

CREATE OR REPLACE FUNCTION public.find_patient_by_code(p_code TEXT)
RETURNS TABLE(id UUID, name TEXT) LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Require authentication: unauthenticated callers cannot enumerate user codes
  -- (the anon key alone must not return any user data).
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;
  RETURN QUERY
    SELECT p.id, p.name FROM public.profiles p
    WHERE UPPER(TRIM(p.patient_code)) = UPPER(TRIM(p_code))
      AND p.status = 'active'
      -- Code is only usable while subscription is active or in the cancelling grace period
      AND p.subscription_status IN ('active', 'cancelling');
END; $$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE v_pharmacy_id UUID;
        v_role        TEXT;
BEGIN
  BEGIN v_pharmacy_id := (NEW.raw_user_meta_data->>'pharmacy_id')::UUID;
  EXCEPTION WHEN others THEN v_pharmacy_id := NULL; END;
  -- Prevent self-assignment of privileged roles during self-registration.
  -- PHARMACY_ADMIN and SUPER_ADMIN can only be assigned server-side (via
  -- assign-license Edge Function or 03_ADMIN.sql).
  v_role := COALESCE(NEW.raw_user_meta_data->>'role', 'BASE_PATIENT');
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ================================================================
-- REALTIME
-- ================================================================
ALTER TABLE public.caregiver_requests REPLICA IDENTITY FULL;
ALTER TABLE public.connections        REPLICA IDENTITY FULL;
ALTER TABLE public.hub_requests       REPLICA IDENTITY FULL;
ALTER TABLE public.user_notifications REPLICA IDENTITY FULL;

DO $$ DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['caregiver_requests','connections','hub_requests','user_notifications'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = t)
    THEN EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END; $$;

-- ================================================================
-- DOSE STOCK TRIGGER
-- When a dose status changes to TAKEN, automatically decrement the
-- medication's remaining_doses. When undone (back to SCHEDULED),
-- add the units back. SECURITY DEFINER bypasses RLS so this works
-- whether the dose is confirmed by the patient or a caregiver.
-- ================================================================
CREATE OR REPLACE FUNCTION public.update_stock_on_dose_status()
RETURNS TRIGGER AS $$
DECLARE
  dose_units NUMERIC;
  raw_units  TEXT;
BEGIN
  -- Extract the leading numeric value from the dosage string.
  -- Handles both dot and comma decimal separators:
  --   "2.5 compressa" → "2.5" → 2.5
  --   "1,5 compressa" → "1,5" → replace "," → "1.5" → 1.5
  --   "2 compressa"   → "2"   → 2
  raw_units := (regexp_match(NEW.dosage, '^([0-9]+(?:[.,][0-9]+)?)'))[1];
  IF raw_units IS NULL THEN
    dose_units := 1;
  ELSE
    dose_units := replace(raw_units, ',', '.')::NUMERIC;
  END IF;
  IF dose_units IS NULL OR dose_units <= 0 THEN dose_units := 1; END IF;

  -- Dose taken: decrement stock
  IF NEW.status = 'TAKEN' AND (OLD.status IS NULL OR OLD.status != 'TAKEN') THEN
    UPDATE public.medications
    SET remaining_doses = GREATEST(0, remaining_doses - dose_units)
    WHERE id = NEW.medication_id AND total_doses > 0 AND remaining_doses > 0;
  END IF;

  -- Dose undone (back to SCHEDULED): restore stock
  IF NEW.status = 'SCHEDULED' AND OLD.status = 'TAKEN' THEN
    UPDATE public.medications
    SET remaining_doses = remaining_doses + dose_units
    WHERE id = NEW.medication_id AND total_doses > 0;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_update_stock_on_dose ON public.doses;
CREATE TRIGGER trg_update_stock_on_dose
  AFTER UPDATE ON public.doses
  FOR EACH ROW
  EXECUTE FUNCTION public.update_stock_on_dose_status();

-- ================================================================
-- REFILL STOCK TRIGGER
-- When a refill_request status changes to PICKED_UP or DELIVERED,
-- automatically add one full package (total_doses) to the medication's
-- remaining_doses. SECURITY DEFINER bypasses RLS so it works when a
-- pharmacy admin (who cannot directly update patient medications) is
-- the one confirming the pickup/delivery.
-- ================================================================
CREATE OR REPLACE FUNCTION public.update_stock_on_refill_completion()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status IN ('PICKED_UP', 'DELIVERED')
     AND OLD.status NOT IN ('PICKED_UP', 'DELIVERED')
     AND NEW.medication_id IS NOT NULL
  THEN
    UPDATE public.medications
    SET remaining_doses = remaining_doses + total_doses
    WHERE id = NEW.medication_id
      AND total_doses > 0;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_update_stock_on_refill ON public.refill_requests;
CREATE TRIGGER trg_update_stock_on_refill
  AFTER UPDATE ON public.refill_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.update_stock_on_refill_completion();
ALTER TABLE public.profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medications         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doses               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vitals              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connections         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caregiver_requests  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacies          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.licenses            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refill_requests     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_requests        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions  ENABLE ROW LEVEL SECURITY;

-- Drop all existing policies for idempotent re-runs
DROP POLICY IF EXISTS profiles_read             ON public.profiles;
DROP POLICY IF EXISTS profiles_read_v2          ON public.profiles;
DROP POLICY IF EXISTS profiles_insert           ON public.profiles;
DROP POLICY IF EXISTS profiles_insert_new       ON public.profiles;
DROP POLICY IF EXISTS profiles_update           ON public.profiles;
DROP POLICY IF EXISTS profiles_delete           ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_read ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_update ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_delete ON public.profiles;
DROP POLICY IF EXISTS profiles_patient_code_lookup ON public.profiles;
DROP POLICY IF EXISTS profiles_pharmacy_admin_update ON public.profiles;
DROP POLICY IF EXISTS medications_read          ON public.medications;
DROP POLICY IF EXISTS medications_insert        ON public.medications;
DROP POLICY IF EXISTS medications_update        ON public.medications;
DROP POLICY IF EXISTS medications_delete        ON public.medications;
DROP POLICY IF EXISTS medications_super_admin   ON public.medications;
DROP POLICY IF EXISTS doses_read                ON public.doses;
DROP POLICY IF EXISTS doses_insert              ON public.doses;
DROP POLICY IF EXISTS doses_update              ON public.doses;
DROP POLICY IF EXISTS doses_delete              ON public.doses;
DROP POLICY IF EXISTS doses_super_admin         ON public.doses;
DROP POLICY IF EXISTS vitals_read               ON public.vitals;
DROP POLICY IF EXISTS vitals_insert             ON public.vitals;
DROP POLICY IF EXISTS vitals_update             ON public.vitals;
DROP POLICY IF EXISTS vitals_delete             ON public.vitals;
DROP POLICY IF EXISTS vitals_super_admin        ON public.vitals;
DROP POLICY IF EXISTS connections_read          ON public.connections;
DROP POLICY IF EXISTS connections_insert        ON public.connections;
DROP POLICY IF EXISTS connections_update        ON public.connections;
DROP POLICY IF EXISTS connections_caregiver_self_update ON public.connections;
DROP POLICY IF EXISTS connections_delete        ON public.connections;
DROP POLICY IF EXISTS connections_super_admin   ON public.connections;
DROP POLICY IF EXISTS caregiver_requests_read   ON public.caregiver_requests;
DROP POLICY IF EXISTS caregiver_requests_insert ON public.caregiver_requests;
DROP POLICY IF EXISTS caregiver_requests_update ON public.caregiver_requests;
DROP POLICY IF EXISTS caregiver_requests_delete ON public.caregiver_requests;
DROP POLICY IF EXISTS caregiver_requests_super_admin ON public.caregiver_requests;
DROP POLICY IF EXISTS pharmacies_read           ON public.pharmacies;
DROP POLICY IF EXISTS pharmacies_insert         ON public.pharmacies;
DROP POLICY IF EXISTS pharmacies_update         ON public.pharmacies;
DROP POLICY IF EXISTS pharmacies_delete         ON public.pharmacies;
DROP POLICY IF EXISTS pharmacies_super_admin    ON public.pharmacies;
DROP POLICY IF EXISTS licenses_read             ON public.licenses;
DROP POLICY IF EXISTS licenses_insert           ON public.licenses;
DROP POLICY IF EXISTS licenses_update           ON public.licenses;
DROP POLICY IF EXISTS licenses_delete           ON public.licenses;
DROP POLICY IF EXISTS licenses_super_admin      ON public.licenses;
DROP POLICY IF EXISTS offers_read               ON public.offers;
DROP POLICY IF EXISTS offers_insert             ON public.offers;
DROP POLICY IF EXISTS offers_update             ON public.offers;
DROP POLICY IF EXISTS offers_delete             ON public.offers;
DROP POLICY IF EXISTS offers_super_admin        ON public.offers;
DROP POLICY IF EXISTS refill_requests_read      ON public.refill_requests;
DROP POLICY IF EXISTS refill_requests_insert    ON public.refill_requests;
DROP POLICY IF EXISTS refill_requests_update    ON public.refill_requests;
DROP POLICY IF EXISTS refill_requests_delete    ON public.refill_requests;
DROP POLICY IF EXISTS refill_requests_super_admin ON public.refill_requests;
DROP POLICY IF EXISTS hub_requests_read         ON public.hub_requests;
DROP POLICY IF EXISTS hub_requests_insert       ON public.hub_requests;
DROP POLICY IF EXISTS hub_requests_update       ON public.hub_requests;
DROP POLICY IF EXISTS hub_requests_delete       ON public.hub_requests;
DROP POLICY IF EXISTS hub_requests_super_admin  ON public.hub_requests;
DROP POLICY IF EXISTS user_notifications_read   ON public.user_notifications;
DROP POLICY IF EXISTS user_notifications_insert ON public.user_notifications;
DROP POLICY IF EXISTS user_notifications_update ON public.user_notifications;
DROP POLICY IF EXISTS user_notifications_delete ON public.user_notifications;
DROP POLICY IF EXISTS user_notifications_super_admin ON public.user_notifications;
DROP POLICY IF EXISTS sub_events_read           ON public.subscription_events;
DROP POLICY IF EXISTS sub_events_super_admin    ON public.subscription_events;
DROP POLICY IF EXISTS push_sub_self             ON public.push_subscriptions;

-- PROFILES
CREATE POLICY profiles_read ON public.profiles FOR SELECT USING (
  auth.uid() = id
  OR EXISTS (SELECT 1 FROM public.connections WHERE caregiver_id = auth.uid() AND patient_id = profiles.id)
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = auth.uid() AND caregiver_id = profiles.id)
  OR EXISTS (SELECT 1 FROM public.licenses l JOIN public.pharmacies p ON l.pharmacy_id = p.id
             WHERE p.admin_id = auth.uid() AND LOWER(TRIM(l.patient_email)) = LOWER(TRIM(profiles.email)))
);
CREATE POLICY profiles_insert   ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
-- Prevent role escalation: users can update their own profile but cannot
-- change their role to SUPER_ADMIN or PHARMACY_ADMIN.
-- A separate policy allows existing PHARMACY_ADMINs to update their own profile.
CREATE POLICY profiles_update   ON public.profiles FOR UPDATE
  USING  (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role NOT IN ('SUPER_ADMIN', 'PHARMACY_ADMIN')
    -- Block pharmacy_id manipulation
    AND (
      pharmacy_id IS NULL
      OR pharmacy_id = (SELECT p.pharmacy_id FROM public.profiles p WHERE p.id = auth.uid())
    )
    -- Block subscription / payment field bypass: these are only writable by the
    -- Stripe webhook and sync-subscription Edge Function (both use service role).
    -- A user setting subscription_status='active' or patient_code='XYZ' via the
    -- client SDK is a complete paywall bypass — this clause prevents it.
    AND EXISTS (
      SELECT 1 FROM public.profiles old WHERE old.id = auth.uid()
        AND old.subscription_status   = subscription_status
        AND old.patient_code          IS NOT DISTINCT FROM patient_code
        AND old.stripe_customer_id    IS NOT DISTINCT FROM stripe_customer_id
        AND old.stripe_subscription_id IS NOT DISTINCT FROM stripe_subscription_id
        AND old.subscription_ends_at  IS NOT DISTINCT FROM subscription_ends_at
    )
  );
-- Pharmacy admins can update their own profile fields (name, phone, settings)
-- but cannot escalate to SUPER_ADMIN.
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
CREATE POLICY profiles_delete   ON public.profiles FOR DELETE USING (auth.uid() = id);
CREATE POLICY profiles_super_admin_read   ON public.profiles FOR SELECT USING (public.is_super_admin());
CREATE POLICY profiles_super_admin_update ON public.profiles FOR UPDATE USING (public.is_super_admin());
CREATE POLICY profiles_super_admin_delete ON public.profiles FOR DELETE USING (public.is_super_admin());
CREATE POLICY profiles_pharmacy_admin_update ON public.profiles FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.licenses l JOIN public.pharmacies ph ON l.pharmacy_id = ph.id
          WHERE ph.admin_id = auth.uid() AND LOWER(TRIM(l.patient_email)) = LOWER(TRIM(profiles.email)))
);

-- MEDICATIONS
CREATE POLICY medications_read   ON public.medications FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = medications.patient_id AND caregiver_id = auth.uid() AND (permissions->>'view')::boolean = true)
);
CREATE POLICY medications_insert ON public.medications FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = medications.patient_id AND caregiver_id = auth.uid() AND (permissions->>'canAdd')::boolean = true)
);
CREATE POLICY medications_update ON public.medications FOR UPDATE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = medications.patient_id AND caregiver_id = auth.uid() AND (permissions->>'edit')::boolean = true)
  -- Also allow caregivers with 'confirm' to update medications so stock can
  -- be decremented when they confirm a dose on behalf of the patient.
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = medications.patient_id AND caregiver_id = auth.uid() AND (permissions->>'confirm')::boolean = true)
);
CREATE POLICY medications_delete ON public.medications FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = medications.patient_id AND caregiver_id = auth.uid() AND (permissions->>'edit')::boolean = true)
);
CREATE POLICY medications_super_admin ON public.medications FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- DOSES
CREATE POLICY doses_read   ON public.doses FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = doses.patient_id AND caregiver_id = auth.uid() AND (permissions->>'view')::boolean = true)
);
CREATE POLICY doses_insert ON public.doses FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = doses.patient_id AND caregiver_id = auth.uid() AND (permissions->>'canAdd')::boolean = true)
);
CREATE POLICY doses_update ON public.doses FOR UPDATE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = doses.patient_id AND caregiver_id = auth.uid() AND (permissions->>'confirm')::boolean = true)
);
CREATE POLICY doses_delete ON public.doses FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = doses.patient_id AND caregiver_id = auth.uid() AND (permissions->>'edit')::boolean = true)
);
CREATE POLICY doses_super_admin ON public.doses FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- VITALS
CREATE POLICY vitals_read   ON public.vitals FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = vitals.patient_id AND caregiver_id = auth.uid() AND (permissions->>'view')::boolean = true)
);
CREATE POLICY vitals_insert ON public.vitals FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = vitals.patient_id AND caregiver_id = auth.uid() AND (permissions->>'edit')::boolean = true)
);
CREATE POLICY vitals_update ON public.vitals FOR UPDATE USING (patient_id = auth.uid());
CREATE POLICY vitals_delete ON public.vitals FOR DELETE USING (patient_id = auth.uid());
CREATE POLICY vitals_super_admin ON public.vitals FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- CONNECTIONS
CREATE POLICY connections_read   ON public.connections FOR SELECT USING (caregiver_id = auth.uid() OR patient_id = auth.uid());
CREATE POLICY connections_insert ON public.connections FOR INSERT WITH CHECK (patient_id = auth.uid());
-- Patient updates permissions; caregiver updates their own notification delay
CREATE POLICY connections_update ON public.connections FOR UPDATE USING (patient_id = auth.uid());
CREATE POLICY connections_caregiver_self_update ON public.connections FOR UPDATE USING (caregiver_id = auth.uid()) WITH CHECK (caregiver_id = auth.uid());
CREATE POLICY connections_delete ON public.connections FOR DELETE USING (caregiver_id = auth.uid() OR patient_id = auth.uid());
CREATE POLICY connections_super_admin ON public.connections FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- CAREGIVER_REQUESTS
CREATE POLICY caregiver_requests_read   ON public.caregiver_requests FOR SELECT USING (caregiver_id = auth.uid() OR patient_id = auth.uid());
CREATE POLICY caregiver_requests_insert ON public.caregiver_requests FOR INSERT WITH CHECK (caregiver_id = auth.uid());
CREATE POLICY caregiver_requests_update ON public.caregiver_requests FOR UPDATE USING (patient_id = auth.uid());
CREATE POLICY caregiver_requests_delete ON public.caregiver_requests FOR DELETE USING (caregiver_id = auth.uid() OR patient_id = auth.uid());
CREATE POLICY caregiver_requests_super_admin ON public.caregiver_requests FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- PHARMACIES
-- Require authentication: anon callers cannot enumerate pharmacy data
-- (webhook_url, admin_id, license counts must not be publicly readable).
CREATE POLICY pharmacies_read   ON public.pharmacies FOR SELECT USING (auth.uid() IS NOT NULL);
-- Only SUPER_ADMIN can insert pharmacies directly; all provisioning goes through
-- the assign-license Edge Function which uses the service role key and bypasses RLS.
CREATE POLICY pharmacies_insert ON public.pharmacies FOR INSERT WITH CHECK (public.is_super_admin());
CREATE POLICY pharmacies_update ON public.pharmacies FOR UPDATE USING (auth.uid() = admin_id);
CREATE POLICY pharmacies_delete ON public.pharmacies FOR DELETE USING (auth.uid() = admin_id);
CREATE POLICY pharmacies_super_admin ON public.pharmacies FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- LICENSES
CREATE POLICY licenses_read ON public.licenses FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = licenses.pharmacy_id)
  OR LOWER(TRIM(licenses.patient_email)) = LOWER(TRIM(auth.jwt() ->> 'email'))
  OR public.is_caregiver_for_license(licenses.patient_email)
  OR (auth.jwt()->'app_metadata'->>'role') = 'SUPER_ADMIN'
);
CREATE POLICY licenses_insert ON public.licenses FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);
CREATE POLICY licenses_update ON public.licenses FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = licenses.pharmacy_id)
);
CREATE POLICY licenses_delete ON public.licenses FOR DELETE USING (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
  OR LOWER(TRIM(patient_email)) = LOWER(TRIM(auth.jwt() ->> 'email'))
);
CREATE POLICY licenses_super_admin ON public.licenses FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- OFFERS
-- Require authentication before any offer is visible — prevents anonymous
-- enumeration of public offers via the anon key.
CREATE POLICY offers_read ON public.offers FOR SELECT USING (
  auth.uid() IS NOT NULL AND (
    is_private = false
    OR EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = offers.pharmacy_id)
    OR (is_private = true AND EXISTS (
      SELECT 1 FROM public.profiles WHERE id = auth.uid() AND pharmacy_id = offers.pharmacy_id
    ))
    OR (is_private = true AND EXISTS (
      SELECT 1 FROM public.connections c
      JOIN public.profiles p ON p.id = c.patient_id
      WHERE c.caregiver_id = auth.uid()
      AND p.pharmacy_id = offers.pharmacy_id
    ))
  )
);
CREATE POLICY offers_insert ON public.offers FOR INSERT WITH CHECK (EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id));
CREATE POLICY offers_update ON public.offers FOR UPDATE USING (EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id));
CREATE POLICY offers_delete ON public.offers FOR DELETE USING (EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id));
CREATE POLICY offers_super_admin ON public.offers FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- REFILL_REQUESTS
CREATE POLICY refill_requests_read ON public.refill_requests FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = refill_requests.pharmacy_id)
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = refill_requests.patient_id AND caregiver_id = auth.uid() AND (permissions->>'manageRefills')::boolean = true)
);
CREATE POLICY refill_requests_insert ON public.refill_requests FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = refill_requests.patient_id AND caregiver_id = auth.uid() AND (permissions->>'manageRefills')::boolean = true)
);
CREATE POLICY refill_requests_update ON public.refill_requests FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);
CREATE POLICY refill_requests_delete ON public.refill_requests FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);
CREATE POLICY refill_requests_super_admin ON public.refill_requests FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- HUB_REQUESTS
CREATE POLICY hub_requests_read   ON public.hub_requests FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = hub_requests.pharmacy_id)
);
CREATE POLICY hub_requests_insert ON public.hub_requests FOR INSERT WITH CHECK (patient_id = auth.uid());
CREATE POLICY hub_requests_update ON public.hub_requests FOR UPDATE USING (EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = hub_requests.pharmacy_id));
CREATE POLICY hub_requests_delete ON public.hub_requests FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);
CREATE POLICY hub_requests_super_admin ON public.hub_requests FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- USER_NOTIFICATIONS
CREATE POLICY user_notifications_read   ON public.user_notifications FOR SELECT USING (user_id = auth.uid());
CREATE POLICY user_notifications_insert ON public.user_notifications FOR INSERT WITH CHECK (user_id = auth.uid() OR public.is_super_admin());
CREATE POLICY user_notifications_update ON public.user_notifications FOR UPDATE USING (user_id = auth.uid());
CREATE POLICY user_notifications_delete ON public.user_notifications FOR DELETE USING (user_id = auth.uid());
CREATE POLICY user_notifications_super_admin ON public.user_notifications FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- SUBSCRIPTION_EVENTS
CREATE POLICY sub_events_read        ON public.subscription_events FOR SELECT USING (user_id = auth.uid());
CREATE POLICY sub_events_super_admin ON public.subscription_events FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- PUSH_SUBSCRIPTIONS
CREATE POLICY push_sub_self ON public.push_subscriptions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ================================================================
-- MIGRATIONS (safe to re-run)
-- ================================================================

-- push_subscriptions: migrate from UNIQUE(endpoint) to UNIQUE(user_id, endpoint)
-- so that multiple users can register the same push endpoint (shared devices).
-- This eliminates the RLS 42501 error when a caregiver uses the same device as a patient.
DO $$
BEGIN
  -- Drop the old single-column unique constraint on endpoint if it exists
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.push_subscriptions'::regclass
      AND contype = 'u'
      AND conname = 'push_subscriptions_endpoint_key'
  ) THEN
    ALTER TABLE public.push_subscriptions DROP CONSTRAINT push_subscriptions_endpoint_key;
  END IF;

  -- Add the composite unique constraint if it doesn't already exist
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.push_subscriptions'::regclass
      AND contype = 'u'
      AND conname = 'push_subscriptions_user_endpoint_key'
  ) THEN
    ALTER TABLE public.push_subscriptions ADD CONSTRAINT push_subscriptions_user_endpoint_key UNIQUE (user_id, endpoint);
  END IF;
END $$;

-- Cleanup: clear stale patient codes for any users whose subscription is not active.
-- Safe to re-run. Fixes accounts where the Stripe webhook failed to clear the code.
UPDATE public.profiles
SET patient_code = NULL
WHERE patient_code IS NOT NULL
  AND subscription_status NOT IN ('active', 'cancelling');
