// PharmaVia — Sync Subscription after Stripe Checkout
// Deploy: supabase functions deploy sync-subscription
//
// Called by the app immediately after Stripe returns ?checkout=success.
// Uses the Stripe API to verify the most recent checkout session for
// this customer and — if paid — activates the subscription in Supabase
// without waiting for a webhook. Acts as a reliable webhook fallback.
//
// Required secrets (same as create-checkout-session):
//   STRIPE_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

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

    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
    if (!stripeKey) {
      // Stripe not configured — activate locally for dev testing
      const charset = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
      let code = 'PV-';
      for (let i = 0; i < 6; i++) code += charset[Math.floor(Math.random() * charset.length)];

      const { data: profile } = await supabase.from('profiles').select('patient_code').eq('id', user.id).single();
      await supabase.from('profiles').update({
        subscription_status: 'active',
        patient_code: profile?.patient_code || code,
      }).eq('id', user.id);

      return new Response(JSON.stringify({ activated: true, dev: true }), {
        headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    // ── Stripe lookup ─────────────────────────────────────────────
    const stripe = new Stripe(stripeKey, { apiVersion: '2024-04-10' });

    // Get this user's Stripe customer ID
    const { data: profile } = await supabase
      .from('profiles')
      .select('stripe_customer_id, patient_code, subscription_status')
      .eq('id', user.id)
      .single();

    if (!profile) return new Response(JSON.stringify({ error: 'Profile not found' }), { status: 404, headers: CORS });

    // Already active — nothing to do
    if (profile.subscription_status === 'active') {
      return new Response(JSON.stringify({ already_active: true, patient_code: profile.patient_code }), {
        headers: { ...CORS, 'Content-Type': 'application/json' }
      });
    }

    if (!profile.stripe_customer_id) {
      return new Response(JSON.stringify({ error: 'No Stripe customer found. Complete payment first.' }), {
        status: 404, headers: CORS
      });
    }

    // List the customer's subscriptions — find an active one
    const subscriptions = await stripe.subscriptions.list({
      customer: profile.stripe_customer_id,
      status: 'active',
      limit: 1,
    });

    if (subscriptions.data.length === 0) {
      // No active subscription in Stripe — if the DB still thinks the user is
      // active, correct it now and clear the patient code so the UI gates properly.
      if (profile.subscription_status === 'active' || profile.subscription_status === 'cancelling') {
        await supabase.from('profiles').update({
          subscription_status: 'inactive',
          stripe_subscription_id: null,
          subscription_ends_at: null,
          patient_code: null,
        }).eq('id', user.id);
        await supabase.from('user_notifications').insert({
          user_id: user.id,
          title: 'Abbonamento Terminato',
          message: 'Nessun abbonamento attivo trovato. Il tuo Caregiver Link è stato disattivato.',
          type: 'system',
          read: false,
        }).catch(() => {});
        return new Response(JSON.stringify({ deactivated: true }), {
          headers: { ...CORS, 'Content-Type': 'application/json' }
        });
      }
      return new Response(JSON.stringify({ error: 'No active subscription found in Stripe.' }), {
        status: 404, headers: CORS
      });
    }

    const sub = subscriptions.data[0];
    const subscriptionEndsAt = new Date(sub.current_period_end * 1000).toISOString();

    // Generate patient code if missing
    const charset = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    // Derive a deterministic patient code from the user's UUID (collision-free by design)
    let code = profile.patient_code;
    if (!code) {
      const charset = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
      const hex = user.id.replace(/-/g, '').slice(-10);
      let num = BigInt('0x' + hex);
      let suffix = '';
      for (let i = 0; i < 8; i++) { suffix = charset[Number(num % 34n)] + suffix; num = num / 34n; }
      code = 'PV-' + suffix;
    }

    // Activate in Supabase
    await supabase.from('profiles').update({
      subscription_status: 'active',
      stripe_subscription_id: sub.id,
      subscription_ends_at: subscriptionEndsAt,
      patient_code: code,
    }).eq('id', user.id);

    // Send in-app notification
    await supabase.from('user_notifications').insert({
      user_id: user.id,
      title: '✅ Abbonamento Attivato!',
      message: `Il tuo Caregiver Link è attivo. Il tuo codice PV è: ${code}. Condividilo con il tuo caregiver.`,
      type: 'system',
      read: false,
    });

    return new Response(
      JSON.stringify({ activated: true, patient_code: code }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('[sync-subscription]', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: CORS });
  }
});
