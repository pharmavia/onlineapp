// PharmaVia — Cancel Stripe Subscription
// Deploy: supabase functions deploy cancel-subscription
//
// Cancels the subscription at the end of the current billing period so the
// patient keeps access until the date they already paid for.
//
// Required secrets: STRIPE_SECRET_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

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
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // ── Auth ──────────────────────────────────────────────────────
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });
    }
    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    );
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), { status: 401, headers: CORS });
    }

    // ── Fetch profile ─────────────────────────────────────────────
    const { data: profile } = await supabase
      .from('profiles')
      .select('stripe_subscription_id, subscription_status, subscription_ends_at')
      .eq('id', user.id)
      .single();

    if (!profile?.stripe_subscription_id) {
      return new Response(
        JSON.stringify({ error: 'Nessun abbonamento attivo trovato.' }),
        { status: 404, headers: CORS }
      );
    }

    if (profile.subscription_status === 'cancelling') {
      // Already scheduled for cancellation — return current end date
      return new Response(
        JSON.stringify({ success: true, alreadyCancelling: true, endsAt: profile.subscription_ends_at }),
        { headers: { ...CORS, 'Content-Type': 'application/json' } }
      );
    }

    // ── Stripe cancellation (at period end) ───────────────────────
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY');
    if (!stripeKey) {
      // Dev mode: mark directly without Stripe
      await supabase.from('profiles').update({ subscription_status: 'inactive', patient_code: null }).eq('id', user.id);
      return new Response(JSON.stringify({ success: true, dev: true }), { headers: CORS });
    }

    const stripe = new Stripe(stripeKey, { apiVersion: '2024-04-10' });

    const sub = await stripe.subscriptions.update(profile.stripe_subscription_id, {
      cancel_at_period_end: true,
    });

    const endsAt = new Date(sub.current_period_end * 1000).toISOString();

    // Update profile: mark as cancelling, keep patient_code until the subscription
    // is actually deleted (customer.subscription.deleted webhook will clear it then).
    await supabase.from('profiles').update({
      subscription_status: 'cancelling',
      subscription_ends_at: endsAt,
    }).eq('id', user.id);

    // Notify user
    await supabase.from('user_notifications').insert({
      user_id: user.id,
      title: 'Abbonamento in Disdetta',
      message: `Il tuo Caregiver Link rimarrà attivo fino al ${new Date(endsAt).toLocaleDateString('it-IT')}. Dopo quella data il tuo codice PV verrà disattivato.`,
      type: 'system',
      read: false,
    });

    return new Response(
      JSON.stringify({ success: true, endsAt }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } }
    );
  } catch (e) {
    console.error('[cancel-subscription]', e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: CORS });
  }
});
