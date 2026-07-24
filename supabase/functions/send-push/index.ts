// PharmaVia — Send Push Notification Edge Function
// Deploy with: supabase functions deploy send-push
//
// Required secrets (set via supabase secrets set or Supabase dashboard):
//   VAPID_PUBLIC_KEY   — generate with: npx web-push generate-vapid-keys
//   VAPID_PRIVATE_KEY  — (keep secret, never expose to client)
//   VAPID_SUBJECT      — e.g. "mailto:admin@pharmavia.it"

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.48.1';

// CORS origin allowlist — driven by the SITE_URL secret so this function works
// on any domain without redeploying. Set it once:
//   supabase secrets set SITE_URL=https://your-app.vercel.app
function corsHeaders(origin: string | null) {
  const siteUrl = Deno.env.get('SITE_URL') ?? '';
  const allowed = new Set([
    ...( siteUrl ? [siteUrl] : []),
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

  // ── Require authentication ────────────────────────────────────────────────
  // Reject any caller that is not a verified Supabase user.
  // supabase.functions.invoke() automatically forwards the user JWT in the
  // Authorization header, so this never blocks legitimate client calls.
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
  const verifyClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: { user: caller }, error: authErr } = await verifyClient.auth.getUser();
  if (authErr || !caller) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...CORS, 'Content-Type': 'application/json' },
    });
  }
  // ─────────────────────────────────────────────────────────────────────────

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const { userId, title, body, url, notification } = await req.json();
    if (!userId || !title) {
      return new Response(JSON.stringify({ error: 'userId and title are required' }), { status: 400, headers: { ...CORS, 'Content-Type': 'application/json' } });
    }

    // ── Relationship authorisation ────────────────────────────────────────────
    // An authenticated caller may only push to themselves or to users they have
    // an established relationship with (caregiver-patient connection, or a
    // pharmacy admin sending to a licensed patient). This prevents an
    // authenticated user from spamming arbitrary users by knowing their UUID.
    if (caller.id !== userId) {
      let authorized = false;

      // 1. Caregiver-patient connection (bidirectional: patient → caregiver or caregiver → patient)
      const { count: connCount } = await verifyClient
        .from('connections')
        .select('*', { count: 'exact', head: true })
        .or(`and(caregiver_id.eq.${caller.id},patient_id.eq.${userId}),and(patient_id.eq.${caller.id},caregiver_id.eq.${userId})`);
      if (connCount && connCount > 0) authorized = true;

      // 2. Pharmacy admin sending to a licensed patient of their pharmacy
      if (!authorized) {
        const { data: pharmacy } = await verifyClient
          .from('pharmacies')
          .select('id')
          .eq('admin_id', caller.id)
          .maybeSingle();
        if (pharmacy) {
          const { data: targetProfile } = await verifyClient
            .from('profiles')
            .select('pharmacy_id')
            .eq('id', userId)
            .maybeSingle();
          if (targetProfile?.pharmacy_id === pharmacy.id) authorized = true;
        }
      }

      if (!authorized) {
        return new Response(JSON.stringify({ error: 'Forbidden: no relationship with target user' }), {
          status: 403,
          headers: { ...CORS, 'Content-Type': 'application/json' },
        });
      }
    }
    // ─────────────────────────────────────────────────────────────────────────

    // If a notification payload is provided, persist it to the DB using the
    // service-role client (bypasses RLS — safe since this function is server-side).
    if (notification?.title && notification?.message) {
      await supabase.from('user_notifications').insert({
        user_id: userId,
        title: notification.title,
        message: notification.message,
        type: notification.type || 'system',
        read: false,
      });
    }

    // Count total unread notifications for this user to drive the app badge.
    // Queried after the optional insert above so the new notification is included.
    const { count: unreadCount } = await supabase
      .from('user_notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('read', false);
    const badgeCount = unreadCount ?? 0;

    // Fetch all push subscriptions for this user
    const { data: subs, error: subErr } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', userId);

    if (subErr || !subs || subs.length === 0) {
      return new Response(JSON.stringify({ sent: 0, reason: 'no_subscriptions' }), { headers: CORS });
    }

    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY');
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@pharmavia.it';

    if (!vapidPublicKey || !vapidPrivateKey) {
      return new Response(JSON.stringify({ error: 'VAPID keys not configured. See function comments.' }), { status: 500, headers: CORS });
    }

    // web-push via npm ESM (Deno supports npm: specifier)
    const webpush = (await import('npm:web-push@3.6.7')).default;
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const payload = JSON.stringify({ title, body: body || '', url: url || '/', badge: badgeCount });
    const expiredIds: string[] = [];

    const results = await Promise.allSettled(
      subs.map(sub =>
        webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          payload,
        ).catch((err: any) => {
          // 410 Gone = subscription expired, clean it up
          if (err?.statusCode === 410) expiredIds.push(sub.id);
          throw err;
        })
      )
    );

    // Remove expired subscriptions
    if (expiredIds.length > 0) {
      await supabase.from('push_subscriptions').delete().in('id', expiredIds);
    }

    const sent = results.filter(r => r.status === 'fulfilled').length;
    return new Response(JSON.stringify({ sent, total: subs.length }), { headers: CORS });

  } catch (e) {
    console.error('[send-push] Error:', e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500, headers: CORS });
  }
});
