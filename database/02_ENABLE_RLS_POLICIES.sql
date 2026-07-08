-- ================================================================
-- PHARMAVIA DATABASE SETUP - SCRIPT 2 of 4
-- ENABLE ROW-LEVEL SECURITY AND CREATE ALL POLICIES
-- ================================================================
-- Run SECOND in Supabase SQL Editor (after 01_CREATE_TABLES.sql)
-- Safe to re-run: all policies are dropped before recreating.
-- ================================================================

-- ================================================================
-- ENABLE RLS ON ALL TABLES
-- ================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.doses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caregiver_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pharmacies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.licenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refill_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;

-- ================================================================
-- DROP ALL EXISTING POLICIES (safe re-run)
-- ================================================================
DROP POLICY IF EXISTS profiles_read_v2 ON public.profiles;
DROP POLICY IF EXISTS profiles_read ON public.profiles;
DROP POLICY IF EXISTS profiles_insert ON public.profiles;
DROP POLICY IF EXISTS profiles_insert_new ON public.profiles;
DROP POLICY IF EXISTS profiles_update ON public.profiles;
DROP POLICY IF EXISTS profiles_delete ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_read ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_update ON public.profiles;
DROP POLICY IF EXISTS profiles_super_admin_delete ON public.profiles;
DROP POLICY IF EXISTS profiles_patient_code_lookup ON public.profiles; -- removed: replaced by find_patient_by_code() function
DROP POLICY IF EXISTS profiles_pharmacy_admin_update ON public.profiles;

DROP POLICY IF EXISTS medications_read ON public.medications;
DROP POLICY IF EXISTS medications_insert ON public.medications;
DROP POLICY IF EXISTS medications_update ON public.medications;
DROP POLICY IF EXISTS medications_delete ON public.medications;
DROP POLICY IF EXISTS medications_super_admin ON public.medications;

DROP POLICY IF EXISTS doses_read ON public.doses;
DROP POLICY IF EXISTS doses_insert ON public.doses;
DROP POLICY IF EXISTS doses_update ON public.doses;
DROP POLICY IF EXISTS doses_delete ON public.doses;
DROP POLICY IF EXISTS doses_super_admin ON public.doses;

DROP POLICY IF EXISTS vitals_read ON public.vitals;
DROP POLICY IF EXISTS vitals_insert ON public.vitals;
DROP POLICY IF EXISTS vitals_update ON public.vitals;
DROP POLICY IF EXISTS vitals_delete ON public.vitals;
DROP POLICY IF EXISTS vitals_super_admin ON public.vitals;

DROP POLICY IF EXISTS connections_read ON public.connections;
DROP POLICY IF EXISTS connections_insert ON public.connections;
DROP POLICY IF EXISTS connections_update ON public.connections;
DROP POLICY IF EXISTS connections_delete ON public.connections;
DROP POLICY IF EXISTS connections_super_admin ON public.connections;

DROP POLICY IF EXISTS caregiver_requests_read ON public.caregiver_requests;
DROP POLICY IF EXISTS caregiver_requests_insert ON public.caregiver_requests;
DROP POLICY IF EXISTS caregiver_requests_update ON public.caregiver_requests;
DROP POLICY IF EXISTS caregiver_requests_delete ON public.caregiver_requests;
DROP POLICY IF EXISTS caregiver_requests_super_admin ON public.caregiver_requests;

DROP POLICY IF EXISTS pharmacies_read ON public.pharmacies;
DROP POLICY IF EXISTS pharmacies_insert ON public.pharmacies;
DROP POLICY IF EXISTS pharmacies_update ON public.pharmacies;
DROP POLICY IF EXISTS pharmacies_delete ON public.pharmacies;
DROP POLICY IF EXISTS pharmacies_super_admin ON public.pharmacies;

DROP POLICY IF EXISTS licenses_read ON public.licenses;
DROP POLICY IF EXISTS licenses_insert ON public.licenses;
DROP POLICY IF EXISTS licenses_update ON public.licenses;
DROP POLICY IF EXISTS licenses_delete ON public.licenses;
DROP POLICY IF EXISTS licenses_super_admin ON public.licenses;

DROP POLICY IF EXISTS offers_read ON public.offers;
DROP POLICY IF EXISTS offers_insert ON public.offers;
DROP POLICY IF EXISTS offers_update ON public.offers;
DROP POLICY IF EXISTS offers_delete ON public.offers;
DROP POLICY IF EXISTS offers_super_admin ON public.offers;

DROP POLICY IF EXISTS refill_requests_read ON public.refill_requests;
DROP POLICY IF EXISTS refill_requests_insert ON public.refill_requests;
DROP POLICY IF EXISTS refill_requests_update ON public.refill_requests;
DROP POLICY IF EXISTS refill_requests_delete ON public.refill_requests;
DROP POLICY IF EXISTS refill_requests_super_admin ON public.refill_requests;

DROP POLICY IF EXISTS hub_requests_read ON public.hub_requests;
DROP POLICY IF EXISTS hub_requests_insert ON public.hub_requests;
DROP POLICY IF EXISTS hub_requests_update ON public.hub_requests;
DROP POLICY IF EXISTS hub_requests_delete ON public.hub_requests;
DROP POLICY IF EXISTS hub_requests_super_admin ON public.hub_requests;

DROP POLICY IF EXISTS user_notifications_read ON public.user_notifications;
DROP POLICY IF EXISTS user_notifications_insert ON public.user_notifications;
DROP POLICY IF EXISTS user_notifications_update ON public.user_notifications;
DROP POLICY IF EXISTS user_notifications_delete ON public.user_notifications;
DROP POLICY IF EXISTS user_notifications_super_admin ON public.user_notifications;

-- ================================================================
-- PROFILES POLICIES (no recursive role lookups = no infinite recursion)
-- ================================================================
CREATE POLICY profiles_read ON public.profiles
FOR SELECT USING (
  auth.uid() = id
  OR EXISTS (SELECT 1 FROM public.connections WHERE caregiver_id = auth.uid() AND patient_id = profiles.id)
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = auth.uid() AND caregiver_id = profiles.id)
  OR EXISTS (
    SELECT 1 FROM public.licenses l
    JOIN public.pharmacies p ON l.pharmacy_id = p.id
    WHERE p.admin_id = auth.uid()
      AND LOWER(TRIM(l.patient_email)) = LOWER(TRIM(profiles.email))
  )
);

CREATE POLICY profiles_insert ON public.profiles
FOR INSERT WITH CHECK (auth.uid() = id);

CREATE POLICY profiles_update ON public.profiles
FOR UPDATE USING (auth.uid() = id);

CREATE POLICY profiles_delete ON public.profiles
FOR DELETE USING (auth.uid() = id);

-- SUPER_ADMIN full access via inline JWT check (no function call on profiles
-- avoids infinite recursion; is_super_admin() is safe on all other tables)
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

-- NOTE: Patient-code lookup for caregiver pairing is handled by the
-- public.find_patient_by_code() SECURITY DEFINER function in 01_CREATE_TABLES.sql.
-- This exposes ONLY (id, name) — no broad SELECT policy is needed here.

-- PHARMACY_ADMIN can update role and pharmacy_id for patients they have licensed
CREATE POLICY profiles_pharmacy_admin_update ON public.profiles
FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.licenses l
    JOIN public.pharmacies ph ON l.pharmacy_id = ph.id
    WHERE ph.admin_id = auth.uid()
      AND LOWER(TRIM(l.patient_email)) = LOWER(TRIM(profiles.email))
  )
);

-- ================================================================
-- MEDICATIONS POLICIES
-- ================================================================
CREATE POLICY medications_read ON public.medications
FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = medications.patient_id AND caregiver_id = auth.uid() AND (permissions->>'view')::boolean = true)
);

CREATE POLICY medications_insert ON public.medications
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = medications.patient_id AND caregiver_id = auth.uid() AND (permissions->>'canAdd')::boolean = true)
);

CREATE POLICY medications_update ON public.medications
FOR UPDATE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = medications.patient_id AND caregiver_id = auth.uid() AND (permissions->>'edit')::boolean = true)
);

CREATE POLICY medications_delete ON public.medications
FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = medications.patient_id AND caregiver_id = auth.uid() AND (permissions->>'edit')::boolean = true)
);

CREATE POLICY medications_super_admin ON public.medications
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- DOSES POLICIES
-- ================================================================
CREATE POLICY doses_read ON public.doses
FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = doses.patient_id AND caregiver_id = auth.uid() AND (permissions->>'view')::boolean = true)
);

CREATE POLICY doses_insert ON public.doses
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = doses.patient_id AND caregiver_id = auth.uid() AND (permissions->>'canAdd')::boolean = true)
);

CREATE POLICY doses_update ON public.doses
FOR UPDATE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = doses.patient_id AND caregiver_id = auth.uid() AND (permissions->>'confirm')::boolean = true)
);

CREATE POLICY doses_delete ON public.doses
FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = doses.patient_id AND caregiver_id = auth.uid() AND (permissions->>'edit')::boolean = true)
);

CREATE POLICY doses_super_admin ON public.doses
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- VITALS POLICIES
-- ================================================================
CREATE POLICY vitals_read ON public.vitals
FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = vitals.patient_id AND caregiver_id = auth.uid() AND (permissions->>'view')::boolean = true)
);

CREATE POLICY vitals_insert ON public.vitals
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = vitals.patient_id AND caregiver_id = auth.uid() AND (permissions->>'edit')::boolean = true)
);

CREATE POLICY vitals_update ON public.vitals
FOR UPDATE USING (patient_id = auth.uid());

CREATE POLICY vitals_delete ON public.vitals
FOR DELETE USING (patient_id = auth.uid());

CREATE POLICY vitals_super_admin ON public.vitals
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- CONNECTIONS POLICIES
-- ================================================================
CREATE POLICY connections_read ON public.connections
FOR SELECT USING (caregiver_id = auth.uid() OR patient_id = auth.uid());

CREATE POLICY connections_insert ON public.connections
FOR INSERT WITH CHECK (patient_id = auth.uid());

CREATE POLICY connections_update ON public.connections
FOR UPDATE USING (patient_id = auth.uid());

CREATE POLICY connections_delete ON public.connections
FOR DELETE USING (caregiver_id = auth.uid() OR patient_id = auth.uid());

CREATE POLICY connections_super_admin ON public.connections
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- CAREGIVER_REQUESTS POLICIES
-- ================================================================
CREATE POLICY caregiver_requests_read ON public.caregiver_requests
FOR SELECT USING (caregiver_id = auth.uid() OR patient_id = auth.uid());

CREATE POLICY caregiver_requests_insert ON public.caregiver_requests
FOR INSERT WITH CHECK (caregiver_id = auth.uid());

CREATE POLICY caregiver_requests_update ON public.caregiver_requests
FOR UPDATE USING (patient_id = auth.uid());

CREATE POLICY caregiver_requests_delete ON public.caregiver_requests
FOR DELETE USING (caregiver_id = auth.uid() OR patient_id = auth.uid());

CREATE POLICY caregiver_requests_super_admin ON public.caregiver_requests
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- PHARMACIES POLICIES (no role recursion)
-- ================================================================
CREATE POLICY pharmacies_read ON public.pharmacies
FOR SELECT USING (true);

CREATE POLICY pharmacies_insert ON public.pharmacies
FOR INSERT WITH CHECK (auth.uid() = admin_id);

CREATE POLICY pharmacies_update ON public.pharmacies
FOR UPDATE USING (auth.uid() = admin_id);

CREATE POLICY pharmacies_delete ON public.pharmacies
FOR DELETE USING (auth.uid() = admin_id);

CREATE POLICY pharmacies_super_admin ON public.pharmacies
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- LICENSES POLICIES
-- ================================================================
CREATE POLICY licenses_read ON public.licenses
FOR SELECT USING (
  -- Pharmacy admin sees all licenses for their pharmacy
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = licenses.pharmacy_id)
  -- Patient sees their own license: JWT email avoids reading public.profiles (would create cycle)
  OR LOWER(TRIM(licenses.patient_email)) = LOWER(TRIM(auth.jwt() ->> 'email'))
  -- Caregiver with manageRefills permission (via auth.users instead of profiles — no cycle)
  OR public.is_caregiver_for_license(licenses.patient_email)
  -- Super admin sees all
  OR (auth.jwt() -> 'app_metadata' ->> 'role') = 'SUPER_ADMIN'
);

CREATE POLICY licenses_insert ON public.licenses
FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);

CREATE POLICY licenses_update ON public.licenses
FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = licenses.pharmacy_id)
);

CREATE POLICY licenses_delete ON public.licenses
FOR DELETE USING (
  -- Pharmacy admin can revoke any license for their pharmacy
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
  -- Patient can self-disconnect by deleting their own license entry
  OR LOWER(TRIM(patient_email)) = LOWER(TRIM(auth.jwt() ->> 'email'))
);

CREATE POLICY licenses_super_admin ON public.licenses
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- OFFERS POLICIES
-- ================================================================
CREATE POLICY offers_read ON public.offers
FOR SELECT USING (
  is_private = false
  OR EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = offers.pharmacy_id)
);

CREATE POLICY offers_insert ON public.offers
FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);

CREATE POLICY offers_update ON public.offers
FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);

CREATE POLICY offers_delete ON public.offers
FOR DELETE USING (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);

CREATE POLICY offers_super_admin ON public.offers
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- REFILL_REQUESTS POLICIES
-- ================================================================
CREATE POLICY refill_requests_read ON public.refill_requests
FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = refill_requests.pharmacy_id)
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = refill_requests.patient_id AND caregiver_id = auth.uid() AND (permissions->>'manageRefills')::boolean = true)
);

CREATE POLICY refill_requests_insert ON public.refill_requests
FOR INSERT WITH CHECK (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.connections WHERE patient_id = refill_requests.patient_id AND caregiver_id = auth.uid() AND (permissions->>'manageRefills')::boolean = true)
);

CREATE POLICY refill_requests_update ON public.refill_requests
FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);

CREATE POLICY refill_requests_delete ON public.refill_requests
FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);

CREATE POLICY refill_requests_super_admin ON public.refill_requests
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- HUB_REQUESTS POLICIES
-- ================================================================
CREATE POLICY hub_requests_read ON public.hub_requests
FOR SELECT USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = hub_requests.pharmacy_id)
);

CREATE POLICY hub_requests_insert ON public.hub_requests
FOR INSERT WITH CHECK (patient_id = auth.uid());

CREATE POLICY hub_requests_update ON public.hub_requests
FOR UPDATE USING (
  EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = hub_requests.pharmacy_id)
);

CREATE POLICY hub_requests_delete ON public.hub_requests
FOR DELETE USING (
  patient_id = auth.uid()
  OR EXISTS (SELECT 1 FROM public.pharmacies WHERE admin_id = auth.uid() AND id = pharmacy_id)
);

CREATE POLICY hub_requests_super_admin ON public.hub_requests
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- USER_NOTIFICATIONS POLICIES
-- ================================================================
CREATE POLICY user_notifications_read ON public.user_notifications
FOR SELECT USING (user_id = auth.uid());

-- Cross-user notification inserts are handled server-side by the send-push
-- Edge Function (service-role key bypasses RLS). Client-side inserts are
-- restricted to the authenticated user's own notifications only.
CREATE POLICY user_notifications_insert ON public.user_notifications
FOR INSERT WITH CHECK (
  user_id = auth.uid()
  OR public.is_super_admin()
);

CREATE POLICY user_notifications_update ON public.user_notifications
FOR UPDATE USING (user_id = auth.uid());

CREATE POLICY user_notifications_delete ON public.user_notifications
FOR DELETE USING (user_id = auth.uid());

CREATE POLICY user_notifications_super_admin ON public.user_notifications
FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- SUBSCRIPTION_EVENTS POLICIES (Stripe webhook audit log)
-- ================================================================
DROP POLICY IF EXISTS sub_events_read        ON public.subscription_events;
DROP POLICY IF EXISTS sub_events_super_admin ON public.subscription_events;

-- Users can read their own payment history
CREATE POLICY sub_events_read ON public.subscription_events
  FOR SELECT USING (user_id = auth.uid());

-- Only service-role (webhook Edge Function) writes events;
-- super-admin can see everything for support purposes
CREATE POLICY sub_events_super_admin ON public.subscription_events
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- SCRIPT 2 COMPLETE ✓  Next: Run 03_SETUP_FINAL.sql
-- ================================================================
