// PharmaVia — Create Stripe Checkout Session
// Deploy: supabase functions deploy create-checkout-session
//
// Required secrets (supabase secrets set ...):
//   STRIPE_SECRET_KEY          — sk_live_... or sk_test_...
//   STRIPE_PRICE_ID            — price_... (1.99€/month recurring price)
//   STRIPE_PRICE_ID_YEARLY     — price_... (19.90€/year recurring price)
//   SITE_URL                   — e.g. https://app.pharmavia.it
//   SUPABASE_URL               — automatically injected by Supabase
//   SUPABASE_SERVICE_ROLE_KEY  — automatically injected by Supabase

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.48.1';
import Stripe from 'https://esm.sh/stripe@14.21.0?target=deno';

// CORS origin allowlist — driven by SITE_URL secret; no redeploy needed when switching domains.
function corsHeaders(origin: string | null) {
  const siteUrl = Deno.env.get('SITE_URL') ?? '';
  const allowed = new Set([
    ...(siteUrl ? [siteUrl] : []),
    'http://localhost:5173',
    'http://localhost:3000',
  ]);
  const allowedOrigin = origin && allowed.has(origin) ? origin : (siteUrl || 'http://localhost:5173');
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Vary': 'Origin',
  };
}

serve(async (req) => {
  const origin = req.headers.get('Origin');
  const CORS = corsHeaders(origin);
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

  try {
    // ── Auth ──────────────────────────────────────────────────────
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });

    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );
    if (authError || !user) return new Response(JSON.stringify({ error: 'Invalid session' }), { status: 401, headers: CORS });

    // ── Fetch profile ─────────────────────────────────────────────
    const { data: profile } = await supabase
      .from('profiles')
      .select('id, name, email, stripe_customer_id, subscription_status')
      .eq('id', user.id)
      .single();

    if (!profile) return new Response(JSON.stringify({ error: 'Profile not found' }), { status: 404, headers: CORS });

    // Already subscribed — return early so the client can handle it
    if (profile.subscription_status === 'active') {
      return new Response(JSON.stringify({ already_subscribed: true }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    // ── Stripe ────────────────────────────────────────────────────
    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-04-10' });

    // Re-use existing Stripe customer or create one
    let customerId = profile.stripe_customer_id;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: profile.email ?? user.email,
        name: profile.name ?? undefined,
        metadata: { supabase_user_id: user.id },
      });
      customerId = customer.id;
      // Persist immediately so we can look it up in the webhook
      await supabase.from('profiles').update({ stripe_customer_id: customerId }).eq('id', user.id);
    }

    // Determine which price to use based on planType (default: monthly)
    const body = await req.json().catch(() => ({}));
    const planType: 'monthly' | 'yearly' = body?.planType === 'yearly' ? 'yearly' : 'monthly';
    const priceId = planType === 'yearly'
      ? (Deno.env.get('STRIPE_PRICE_ID_YEARLY') ?? Deno.env.get('STRIPE_PRICE_ID')!)
      : Deno.env.get('STRIPE_PRICE_ID')!;

    const siteUrl = Deno.env.get('SITE_URL') || 'http://localhost:5173';

    // Create Checkout Session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${siteUrl}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${siteUrl}/?checkout=cancelled`,
      allow_promotion_codes: true,
      subscription_data: {
        metadata: { supabase_user_id: user.id, plan_type: planType },
      },
      metadata: { supabase_user_id: user.id, plan_type: planType },
    });

    return new Response(
      JSON.stringify({ url: session.url }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('[create-checkout-session]', err);
    return new Response(JSON.stringify({ error: 'Impossibile creare la sessione di pagamento. Riprova.' }), { status: 500, headers: { ...CORS, 'Content-Type': 'application/json' } });
  }
});
