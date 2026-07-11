// PharmaVia — Scheduled Dose-Reminder Edge Function
// Called every 5 minutes by pg_cron (see database/07_DOSE_REMINDERS.sql).
// Can also be invoked manually for testing:
//   curl -X POST https://<ref>.supabase.co/functions/v1/send-dose-reminders \
//        -H "Authorization: Bearer <anon_key>"
//
// Required Supabase secrets (same as send-push):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
// Optional secret for cron-only access:
//   CRON_SECRET  — if set, requests without x-cron-secret header are rejected

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.48.1';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
};

// ── Italy timezone helpers ────────────────────────────────────────────────────

interface ItalyTime {
  date: string;        // YYYY-MM-DD (Italy)
  yesterday: string;   // YYYY-MM-DD (Italy, previous day)
  timeStr: string;     // HH:MM (Italy)
  minutesFromMidnight: number;
}

function getItalyTime(): ItalyTime {
  const now = new Date();

  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  });

  const parts = fmt.formatToParts(now);
  const g = (type: string) => parts.find(p => p.type === type)?.value ?? '00';

  const date = `${g('year')}-${g('month')}-${g('day')}`;
  // Normalise: Intl can return '24' for midnight in some runtimes
  const h = parseInt(g('hour')) % 24;
  const m = parseInt(g('minute'));
  const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const minutesFromMidnight = h * 60 + m;

  // Yesterday's date in Italy timezone
  const yFmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const yesterday = yFmt.format(new Date(now.getTime() - 86_400_000));

  return { date, yesterday, timeStr, minutesFromMidnight };
}

/** Convert total minutes (may be negative or > 1440) to a HH:MM string */
function minutesToTimeStr(totalMinutes: number): string {
  const normalised = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalised / 60);
  const m = normalised % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

// ── Main handler ──────────────────────────────────────────────────────────────

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

  // Optional: restrict to pg_cron calls only when CRON_SECRET is configured
  const cronSecret = Deno.env.get('CRON_SECRET');
  if (cronSecret) {
    const provided = req.headers.get('x-cron-secret');
    if (provided !== cronSecret) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS });
    }
  }

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    const vapidPublicKey  = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY');
    const vapidSubject    = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@pharmavia.it';

    if (!vapidPublicKey || !vapidPrivateKey) {
      return new Response(
        JSON.stringify({ error: 'VAPID keys not configured — set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Supabase secrets.' }),
        { status: 500, headers: CORS },
      );
    }

    const webpush = (await import('npm:web-push@3.6.7')).default;
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const { date, yesterday, timeStr: nowStr, minutesFromMidnight } = getItalyTime();

    // ── Helper: persist in-app notification + send Web Push to all devices ────
    async function notifyUser(
      userId: string,
      title: string,
      body: string,
      message: string,
    ): Promise<void> {
      // Persist in notification centre (Realtime will surface it if app is open)
      await supabase.from('user_notifications').insert({
        user_id: userId, title, message, type: 'system', read: false,
      });

      // Fetch registered push subscriptions
      const { data: subs } = await supabase
        .from('push_subscriptions')
        .select('id, endpoint, p256dh, auth')
        .eq('user_id', userId);

      if (!subs?.length) return;

      const payload = JSON.stringify({ title, body, url: '/' });
      const expiredIds: string[] = [];

      await Promise.allSettled(
        subs.map(s =>
          webpush
            .sendNotification(
              { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
              payload,
            )
            .catch((err: any) => {
              if (err?.statusCode === 410) expiredIds.push(s.id); // subscription expired
            }),
        ),
      );

      if (expiredIds.length) {
        await supabase.from('push_subscriptions').delete().in('id', expiredIds);
      }
    }

    // ── 1. Upcoming doses: due within the next 5 minutes ─────────────────────
    //    Window: [now, now+5] — reminder_sent guards against re-delivery between runs
    const windowEndStr = minutesToTimeStr(minutesFromMidnight + 5);

    const { data: upcoming } = await supabase
      .from('doses')
      .select('id, patient_id, medication_name, dosage, time')
      .eq('status', 'SCHEDULED')
      .eq('date', date)
      .eq('reminder_sent', false)
      .gte('time', nowStr)
      .lte('time', windowEndStr);

    // ── 2. Missed today: 2+ hours past due, still SCHEDULED ──────────────────
    //    Only meaningful if it's past 2 AM Italy time
    const { data: missedToday } = minutesFromMidnight >= 120
      ? await supabase
          .from('doses')
          .select('id, patient_id, medication_name, dosage, time')
          .eq('status', 'SCHEDULED')
          .eq('date', date)
          .eq('reminder_sent', false)
          .lte('time', minutesToTimeStr(minutesFromMidnight - 120))
      : { data: [] as any[] };

    // ── 3. Missed yesterday: any leftover SCHEDULED doses (entire day missed) ─
    const { data: missedYesterday } = await supabase
      .from('doses')
      .select('id, patient_id, medication_name, dosage, time')
      .eq('status', 'SCHEDULED')
      .eq('date', yesterday)
      .eq('reminder_sent', false);

    const allMissed = [...(missedToday ?? []), ...(missedYesterday ?? [])];

    let remindersSent = 0;

    // ── Send upcoming reminders ───────────────────────────────────────────────
    for (const dose of upcoming ?? []) {
      await notifyUser(
        dose.patient_id,
        '💊 Promemoria Farmaco',
        `${dose.medication_name} (${dose.dosage})`,
        `È il momento di prendere ${dose.medication_name} (${dose.dosage}).`,
      );
      // Mark sent so the next cron run doesn't re-deliver
      await supabase.from('doses').update({ reminder_sent: true }).eq('id', dose.id);
      remindersSent++;
    }

    // ── Process missed doses ──────────────────────────────────────────────────
    for (const dose of allMissed) {
      // Flip status to MISSED so the app reflects it on next open
      await supabase
        .from('doses')
        .update({ status: 'MISSED', reminder_sent: true })
        .eq('id', dose.id);

      // Notify the patient
      await notifyUser(
        dose.patient_id,
        '⚠️ Dose Non Presa',
        `Hai saltato ${dose.medication_name} delle ${dose.time}`,
        `Non hai preso ${dose.medication_name} (${dose.dosage}) alle ${dose.time}. Apri l'app per aggiornare lo stato.`,
      );

      // Notify every caregiver connected to this patient
      const { data: conns } = await supabase
        .from('connections')
        .select('caregiver_id, patient_name')
        .eq('patient_id', dose.patient_id);

      for (const conn of conns ?? []) {
        const patientName = conn.patient_name ?? 'Il tuo assistito';
        await notifyUser(
          conn.caregiver_id,
          `⚠️ Dose Saltata — ${patientName}`,
          `${patientName} non ha preso ${dose.medication_name} delle ${dose.time}`,
          `${patientName} non ha preso ${dose.medication_name} (${dose.dosage}) alle ${dose.time}. Controlla nel Caregiver Hub.`,
        );
      }

      remindersSent++;
    }

    return new Response(
      JSON.stringify({
        success: true,
        remindersSent,
        upcoming: upcoming?.length ?? 0,
        missed: allMissed.length,
        checkedAt: new Date().toISOString(),
        italyTime: nowStr,
        italyDate: date,
      }),
      { headers: { ...CORS, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    console.error('[send-dose-reminders]', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: CORS });
  }
});
