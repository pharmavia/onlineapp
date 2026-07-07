-- ================================================================
-- 06_PUSH_NOTIFICATIONS.sql
-- Web Push subscription storage for PharmaVia PWA
-- Run after 05_DELIVERY_INTEGRATION.sql
-- ================================================================

-- ----------------------------------------------------------------
-- 1. push_subscriptions TABLE
-- ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint    TEXT NOT NULL,
  p256dh      TEXT,
  auth        TEXT,
  created_at  TIMESTAMP DEFAULT now(),
  UNIQUE(endpoint)
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
  ON public.push_subscriptions(user_id);

-- ----------------------------------------------------------------
-- 2. RLS — each user manages only their own subscription.
--    The send-push Edge Function uses the service_role key which
--    bypasses RLS, so it can read subscriptions for any user.
-- ----------------------------------------------------------------
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS push_sub_self ON public.push_subscriptions;
CREATE POLICY push_sub_self ON public.push_subscriptions
  FOR ALL USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- ----------------------------------------------------------------
-- SETUP GUIDE
-- ----------------------------------------------------------------
-- 1. Generate VAPID keys (run once in your terminal):
--      npx web-push generate-vapid-keys
--
-- 2. Set secrets in Supabase (Dashboard → Edge Functions → Secrets):
--      VAPID_PUBLIC_KEY   = <public key from step 1>
--      VAPID_PRIVATE_KEY  = <private key from step 1>
--      VAPID_SUBJECT      = mailto:your@email.com
--
-- 3. Add to your Vercel environment variables:
--      VITE_VAPID_PUBLIC_KEY = <same public key>
--
-- 4. Deploy the edge function:
--      supabase functions deploy send-push
--
-- ----------------------------------------------------------------
-- ROLLBACK
-- ----------------------------------------------------------------
-- DROP TABLE IF EXISTS public.push_subscriptions;
