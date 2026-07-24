-- ================================================================
-- PHARMAVIA — SCRIPT 4/4: SECURITY FIX (run on live DB)
-- Closes two publicly-readable tables found by external scanner.
-- Safe to re-run (DROP IF EXISTS + CREATE).
-- ================================================================

-- ----------------------------------------------------------------
-- FIX 1: pharmacies — was USING (true), anyone could read all rows
-- (exposes webhook_url, admin_id, total/used_licenses, etc.)
-- ----------------------------------------------------------------
DROP POLICY IF EXISTS pharmacies_read ON public.pharmacies;

CREATE POLICY pharmacies_read ON public.pharmacies
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- ----------------------------------------------------------------
-- FIX 2: offers — public (is_private = false) offers were readable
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
-- Verification: these queries should return 0 rows when executed
-- with an anonymous (unauthenticated) role.
-- Run in Supabase SQL Editor while logged out, or check with:
--   SELECT COUNT(*) FROM pharmacies;  -- expect 0 for anon
--   SELECT COUNT(*) FROM offers;      -- expect 0 for anon
-- ----------------------------------------------------------------
