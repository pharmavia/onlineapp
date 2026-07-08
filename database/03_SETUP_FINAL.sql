-- ================================================================
-- PHARMAVIA DATABASE SETUP - SCRIPT 3 of 4
-- FINAL SETUP: BACK-FILL + IDEMPOTENT ADDITIONS + VERIFICATION
-- ================================================================
-- Run THIRD in Supabase SQL Editor (after 02_ENABLE_RLS_POLICIES.sql)
-- Safe to re-run — all statements are idempotent.
--
-- Purpose: ensures columns/tables/triggers added over time exist on
-- any database regardless of when it was originally created.
-- Fresh installs from 01_CREATE_TABLES.sql already have all of these
-- so every ALTER TABLE here is a safe no-op.
-- ================================================================

-- ================================================================
-- ENSURE ALL PROFILE COLUMNS EXIST (idempotent)
-- ================================================================
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS show_intro             BOOLEAN    DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS viewed_sections        TEXT[]     DEFAULT '{}';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS registration_status    TEXT       DEFAULT 'active';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS subscription_status    TEXT       DEFAULT 'inactive';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS loyalty_card_number    TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS patient_code           TEXT       UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS streak                 INTEGER    DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url             TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone                  TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS tax_code               TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS consent_accepted_at    TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS privacy_policy_version TEXT       DEFAULT '2026-06-28';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS delivery_address       TEXT;
-- Stripe payment columns (added v3)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS stripe_customer_id     TEXT       UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS stripe_subscription_id TEXT       UNIQUE;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS subscription_ends_at   TIMESTAMPTZ;

-- Stripe fast-lookup indexes (idempotent)
CREATE INDEX IF NOT EXISTS idx_profiles_stripe_customer
  ON public.profiles(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_profiles_stripe_sub
  ON public.profiles(stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;

-- ================================================================
-- ENSURE MEDICATION THRESHOLD COLUMN EXISTS (idempotent)
-- ================================================================
ALTER TABLE public.medications ADD COLUMN IF NOT EXISTS low_stock_threshold INTEGER DEFAULT 5;

-- Clean up legacy policy replaced by find_patient_by_code() function
DROP POLICY IF EXISTS profiles_patient_code_lookup ON public.profiles;

-- ================================================================
-- BACK-FILL: replace NULLs with safe defaults
-- ================================================================
UPDATE public.profiles SET viewed_sections     = '{}'        WHERE viewed_sections     IS NULL;
UPDATE public.profiles SET show_intro          = true        WHERE show_intro          IS NULL;
UPDATE public.profiles SET registration_status = 'active'   WHERE registration_status IS NULL;
UPDATE public.profiles SET subscription_status = 'inactive' WHERE subscription_status IS NULL;

-- ================================================================
-- ENSURE DELIVERY & INTEGRATION COLUMNS EXIST (idempotent)
-- ================================================================
ALTER TABLE public.pharmacies
  ADD COLUMN IF NOT EXISTS webhook_url       TEXT,
  ADD COLUMN IF NOT EXISTS supports_delivery BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delivery_radius   SMALLINT NOT NULL DEFAULT 5;

ALTER TABLE public.refill_requests
  ADD COLUMN IF NOT EXISTS fulfillment_type TEXT NOT NULL DEFAULT 'PICKUP',
  ADD COLUMN IF NOT EXISTS delivery_address TEXT,
  ADD COLUMN IF NOT EXISTS delivery_notes   TEXT;

CREATE INDEX IF NOT EXISTS idx_refill_requests_fulfillment
  ON public.refill_requests(pharmacy_id, fulfillment_type)
  WHERE status IN ('PENDING', 'READY');

-- ================================================================
-- PUSH_SUBSCRIPTIONS (PWA notifications) — idempotent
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

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON public.push_subscriptions(user_id);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS push_sub_self ON public.push_subscriptions;
CREATE POLICY push_sub_self ON public.push_subscriptions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ================================================================
-- SUBSCRIPTION_EVENTS (Stripe webhook audit log) — idempotent
-- ================================================================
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

CREATE INDEX IF NOT EXISTS idx_sub_events_user   ON public.subscription_events(user_id);
CREATE INDEX IF NOT EXISTS idx_sub_events_type   ON public.subscription_events(event_type);
CREATE INDEX IF NOT EXISTS idx_sub_events_stripe ON public.subscription_events(stripe_event_id);

ALTER TABLE public.subscription_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS sub_events_read        ON public.subscription_events;
DROP POLICY IF EXISTS sub_events_super_admin ON public.subscription_events;
CREATE POLICY sub_events_read ON public.subscription_events
  FOR SELECT USING (user_id = auth.uid());
CREATE POLICY sub_events_super_admin ON public.subscription_events
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- ================================================================
-- LICENSE COUNTER TRIGGER — keep pharmacies.used_licenses in sync
-- ================================================================
CREATE OR REPLACE FUNCTION public.sync_used_licenses()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE target_pharmacy_id UUID;
BEGIN
  target_pharmacy_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.pharmacy_id ELSE NEW.pharmacy_id END;
  UPDATE public.pharmacies
    SET used_licenses = (SELECT COUNT(*) FROM public.licenses WHERE pharmacy_id = target_pharmacy_id)
    WHERE id = target_pharmacy_id;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_used_licenses ON public.licenses;
CREATE TRIGGER trg_sync_used_licenses
  AFTER INSERT OR DELETE ON public.licenses
  FOR EACH ROW EXECUTE FUNCTION public.sync_used_licenses();

-- Back-fill: correct all used_licenses counters right now
UPDATE public.pharmacies p
SET used_licenses = (SELECT COUNT(*) FROM public.licenses l WHERE l.pharmacy_id = p.id);

-- ================================================================
-- REALTIME: Full row data for DELETE events + publication setup
-- ================================================================
ALTER TABLE public.caregiver_requests REPLICA IDENTITY FULL;
ALTER TABLE public.connections        REPLICA IDENTITY FULL;
ALTER TABLE public.hub_requests       REPLICA IDENTITY FULL;
ALTER TABLE public.user_notifications REPLICA IDENTITY FULL;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['caregiver_requests','connections','hub_requests','user_notifications'] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND tablename = t
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END;
$$;

-- ================================================================
-- VERIFICATION — confirm everything is wired up before testing
-- ================================================================

-- 1. All tables present
SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;

-- 2. RLS enabled on every table
SELECT tablename, rowsecurity AS rls_enabled
FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;

-- 3. Policy count per table
SELECT tablename, COUNT(*) AS policy_count
FROM pg_policies WHERE schemaname = 'public'
GROUP BY tablename ORDER BY tablename;

-- 4. Signup trigger exists
SELECT trigger_name, event_object_table
FROM information_schema.triggers
WHERE trigger_name = 'on_auth_user_created';

-- 5. Helper functions exist
SELECT proname FROM pg_proc
WHERE proname IN ('is_super_admin', 'is_caregiver_for_license', 'find_patient_by_code', 'sync_used_licenses')
ORDER BY proname;

-- 6. Replica identity set correctly
SELECT c.relname AS table_name,
       CASE c.relreplident WHEN 'f' THEN 'FULL' WHEN 'd' THEN 'DEFAULT' ELSE other END AS replica_identity
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
  AND c.relname IN ('caregiver_requests','connections','hub_requests','user_notifications')
ORDER BY c.relname;

-- 7. License counter back-fill check
SELECT id, name, used_licenses AS stored, (SELECT COUNT(*) FROM public.licenses l WHERE l.pharmacy_id = p.id) AS actual
FROM public.pharmacies p ORDER BY name;

-- ================================================================
-- SCRIPT 3 COMPLETE ✓  Next: Run 04_BOOTSTRAP_SUPER_ADMIN.sql
-- ================================================================
