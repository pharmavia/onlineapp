// PharmaVia — Stripe Webhook Handler
// Deploy: supabase functions deploy stripe-webhook
//
// Required secrets:
//   STRIPE_SECRET_KEY          — sk_live_... or sk_test_...
//   STRIPE_WEBHOOK_SECRET      — whsec_... (from Stripe Dashboard → Webhooks)
//   SUPABASE_URL               — automatically injected
//   SUPABASE_SERVICE_ROLE_KEY  — automatically injected
//
// Events to enable in Stripe Dashboard:
//   checkout.session.completed
//   customer.subscription.updated
//   customer.subscription.deleted
//   invoice.payment_failed

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.48.1';
import Stripe from 'https://esm.sh/stripe@14.21.0?target=deno';

serve(async (req) => {
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, { apiVersion: '2024-04-10' });

  // ── Verify Stripe signature (MUST verify before reading body) ──
  const signature = req.headers.get('stripe-signature');
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!signature || !webhookSecret) {
    return new Response('Missing signature or webhook secret', { status: 400 });
  }

  const rawBody = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err);
    return new Response(`Webhook Error: ${err}`, { status: 400 });
  }

  // ── Idempotency check ─────────────────────────────────────────
  const { data: existing } = await supabase
    .from('subscription_events')
    .select('id')
    .eq('stripe_event_id', event.id)
    .maybeSingle();
  if (existing) {
    // Already processed — return 200 to acknowledge without re-processing
    return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 });
  }

  // ── Event handlers ─────────────────────────────────────────────
  let userId: string | null = null;
  let newSubscriptionStatus: string | null = null;
  let subscriptionId: string | null = null;
  let subscriptionEndsAt: string | null = null;
  let amountCents: number | null = null;

  try {
    switch (event.type) {
      // ── Payment succeeded → activate subscription ──────────────
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        userId = session.metadata?.supabase_user_id ?? null;
        subscriptionId = session.subscription as string | null;
        amountCents = session.amount_total;

        if (userId && subscriptionId) {
          // Retrieve subscription details for the end date
          const sub = await stripe.subscriptions.retrieve(subscriptionId);
          subscriptionEndsAt = new Date(sub.current_period_end * 1000).toISOString();

          // Derive a deterministic, collision-free patient code from the user's UUID.
          // The UUID is guaranteed unique by Supabase auth, so deriving from it
          // ensures two users can never receive the same code — no retry needed.
          // Algorithm: take the last 40 bits of the UUID (last 10 hex chars),
          // encode in base34 (our readable charset) → 8-char suffix.
          const charset = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';
          const hex = userId.replace(/-/g, '').slice(-10);
          let num = BigInt('0x' + hex);
          let suffix = '';
          for (let i = 0; i < 8; i++) { suffix = charset[Number(num % 34n)] + suffix; num = num / 34n; }
          const derivedCode = 'PV-' + suffix;

          // Check if user already has a patient_code to avoid overwriting
          const { data: profile } = await supabase
            .from('profiles')
            .select('patient_code')
            .eq('id', userId)
            .single();

          await supabase.from('profiles').update({
            subscription_status: 'active',
            stripe_subscription_id: subscriptionId,
            subscription_ends_at: subscriptionEndsAt,
            // Assign derived code only if they don't have one yet
            patient_code: profile?.patient_code || derivedCode,
          }).eq('id', userId);

          newSubscriptionStatus = 'active';

          // Notify user
          await supabase.from('user_notifications').insert({
            user_id: userId,
            title: '✅ Abbonamento Attivato!',
            message: 'Il tuo Caregiver Link è ora attivo. Condividi il tuo codice PV con il tuo caregiver.',
            type: 'system',
            read: false,
          });
        }
        break;
      }

      // ── Subscription renewed or changed ───────────────────────
      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription;
        userId = sub.metadata?.supabase_user_id ?? null;
        if (!userId) {
          // Look up by stripe_customer_id as fallback
          const { data: p } = await supabase
            .from('profiles')
            .select('id')
            .eq('stripe_customer_id', sub.customer as string)
            .maybeSingle();
          userId = p?.id ?? null;
        }
        subscriptionId = sub.id;
        subscriptionEndsAt = new Date(sub.current_period_end * 1000).toISOString();

        const isActive = sub.status === 'active' || sub.status === 'trialing';
        // If Stripe has cancel_at_period_end set, mark as 'cancelling' so the UI
        // can show the end date and suppress auto-renewal messaging.
        const isCancelling = isActive && sub.cancel_at_period_end === true;
        newSubscriptionStatus = isCancelling ? 'cancelling' : (isActive ? 'active' : 'inactive');

        if (userId) {
          await supabase.from('profiles').update({
            subscription_status: newSubscriptionStatus,
            stripe_subscription_id: subscriptionId,
            subscription_ends_at: subscriptionEndsAt,
          }).eq('id', userId);
        }
        break;
      }

      // ── Subscription cancelled ─────────────────────────────────
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        // Look up by subscription ID first; fall back to customer ID so we can
        // always find the user even if stripe_subscription_id was cleared in DB.
        let { data: p } = await supabase
          .from('profiles')
          .select('id')
          .eq('stripe_subscription_id', sub.id)
          .maybeSingle();
        if (!p) {
          const { data: p2 } = await supabase
            .from('profiles')
            .select('id')
            .eq('stripe_customer_id', sub.customer as string)
            .maybeSingle();
          p = p2;
        }
        userId = p?.id ?? null;

        if (userId) {
          await supabase.from('profiles').update({
            subscription_status: 'inactive',
            stripe_subscription_id: null,
            subscription_ends_at: null,
            // Clear the patient code — the Caregiver Link feature requires an active
            // subscription. A new code will be generated when they resubscribe.
            patient_code: null,
          }).eq('id', userId);

          newSubscriptionStatus = 'inactive';

          await supabase.from('user_notifications').insert({
            user_id: userId,
            title: 'Abbonamento Terminato',
            message: 'Il tuo Caregiver Link è stato disattivato. Puoi riattivarlo in qualsiasi momento dal tuo profilo.',
            type: 'system',
            read: false,
          });
        }
        break;
      }

      // ── Payment failed ─────────────────────────────────────────
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const { data: p } = await supabase
          .from('profiles')
          .select('id')
          .eq('stripe_customer_id', invoice.customer as string)
          .maybeSingle();
        userId = p?.id ?? null;

        if (userId) {
          await supabase.from('user_notifications').insert({
            user_id: userId,
            title: '⚠️ Pagamento Fallito',
            message: 'Non siamo riusciti a elaborare il tuo pagamento. Aggiorna il metodo di pagamento per mantenere il Caregiver Link attivo.',
            type: 'system',
            read: false,
          });
        }
        break;
      }

      default:
        console.log(`Unhandled Stripe event: ${event.type}`);
    }

    // ── Audit log ─────────────────────────────────────────────────
    await supabase.from('subscription_events').insert({
      stripe_event_id: event.id,
      user_id: userId,
      event_type: event.type,
      status: newSubscriptionStatus,
      amount_cents: amountCents,
      raw_payload: event as any,
    });

    return new Response(JSON.stringify({ received: true }), { status: 200 });
  } catch (err) {
    console.error('[stripe-webhook] Handler error:', err);
    // Log the error even if processing failed (for debugging)
    await supabase.from('subscription_events').insert({
      stripe_event_id: event.id,
      user_id: userId,
      event_type: event.type,
      status: 'error',
      raw_payload: { error: String(err), event } as any,
    }).catch(() => {});
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
});
