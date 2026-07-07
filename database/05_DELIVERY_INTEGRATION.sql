-- ================================================================
-- 05_DELIVERY_INTEGRATION.sql
-- Adds delivery support and gestionale integration to PharmaVia
-- Run after 04_BOOTSTRAP_SUPER_ADMIN.sql
-- ================================================================

-- ----------------------------------------------------------------
-- 1. Add delivery + fulfillment fields to refill_requests
-- ----------------------------------------------------------------
ALTER TABLE public.refill_requests
  ADD COLUMN IF NOT EXISTS fulfillment_type TEXT NOT NULL DEFAULT 'PICKUP'
    CHECK (fulfillment_type IN ('PICKUP', 'DELIVERY')),
  ADD COLUMN IF NOT EXISTS delivery_address TEXT,
  ADD COLUMN IF NOT EXISTS delivery_notes TEXT;

-- New terminal status: DELIVERED (separate from PICKED_UP for pickup)
-- The status column is a free-form TEXT with application-level validation.
-- Existing CHECK constraints (if any) should be updated or dropped first.
-- If you have a CHECK constraint on status, run:
-- ALTER TABLE public.refill_requests DROP CONSTRAINT IF EXISTS refill_requests_status_check;
-- ALTER TABLE public.refill_requests ADD CONSTRAINT refill_requests_status_check
--   CHECK (status IN ('PENDING', 'READY', 'PICKED_UP', 'CANCELLED', 'DELIVERED'));

-- ----------------------------------------------------------------
-- 2. Add integration + delivery settings to pharmacies
-- ----------------------------------------------------------------
ALTER TABLE public.pharmacies
  ADD COLUMN IF NOT EXISTS webhook_url TEXT,
  ADD COLUMN IF NOT EXISTS supports_delivery BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS delivery_radius SMALLINT NOT NULL DEFAULT 5;

-- ----------------------------------------------------------------
-- 3. Index for fast lookup of delivery-type requests
-- ----------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_refill_requests_fulfillment
  ON public.refill_requests(pharmacy_id, fulfillment_type)
  WHERE status IN ('PENDING', 'READY');

-- ----------------------------------------------------------------
-- 4. Optional: RLS policy update
-- Pharmacy admins can already read/update their own refill_requests
-- via existing policies. No changes needed unless you locked columns.
-- ----------------------------------------------------------------

-- ----------------------------------------------------------------
-- ROLLBACK (run these to undo)
-- ----------------------------------------------------------------
-- ALTER TABLE public.refill_requests
--   DROP COLUMN IF EXISTS fulfillment_type,
--   DROP COLUMN IF EXISTS delivery_address,
--   DROP COLUMN IF EXISTS delivery_notes;
-- ALTER TABLE public.pharmacies
--   DROP COLUMN IF EXISTS webhook_url,
--   DROP COLUMN IF EXISTS supports_delivery,
--   DROP COLUMN IF EXISTS delivery_radius;
-- DROP INDEX IF EXISTS idx_refill_requests_fulfillment;
