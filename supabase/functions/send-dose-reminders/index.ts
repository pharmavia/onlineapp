// PharmaVia — Scheduled Dose-Reminder Edge Function
// Called every 5 minutes by pg_cron (see database/07_DOSE_REMINDERS.sql).
// Can also be invoked manually for testing:
//   curl -X POST https://pqgjokbzopqcodakfhtw.supabase.co/functions/v1/send-dose-reminders \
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

/** HH:MM string → minutes from midnight */
function timeToMins(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Query SCHEDULED doses.
 * Selects notify_user_id (09_CAREGIVER_NOTIFICATIONS.sql) with a fallback
 * to patient_id if the column hasn't been added yet.
 */
async function queryDoses(
  supabase: ReturnType<typeof createClient>,
  filters: { date?: string; dateIn?: string[]; timeGte?: string; timeLte?: string },
  withReminderSent = true,
): Promise<any[]> {
  const build = (fields: string) => {
    let q = (supabase as any)
      .from('doses')
      .select(fields)
      .eq('status', 'SCHEDULED');
    if (filters.date)    q = q.eq('date', filters.date);
    if (filters.dateIn)  q = q.in('date', filters.dateIn);
    if (filters.timeGte) q = q.gte('time', filters.timeGte);
    if (filters.timeLte) q = q.lte('time', filters.timeLte);
    if (withReminderSent) q = q.eq('reminder_sent', false);
    return q;
  };

  // Try with new columns first; fall back if they don't exist yet
  const { data, error } = await build(
    'id, patient_id, medication_name, dosage, time, date, reminder_minutes_before, notify_user_id'
  );

  if (error) {
    if (error.code === '42703') {
      if (error.message?.includes('notify_user_id')) {
        console.warn('[send-dose-reminders] notify_user_id missing — run 09_CAREGIVER_NOTIFICATIONS.sql');
        const { data: d2, error: e2 } = await build(
          'id, patient_id, medication_name, dosage, time, date, reminder_minutes_before'
        );
        if (e2) {
          if (withReminderSent && e2.message?.includes('reminder_sent')) {
            console.warn('[send-dose-reminders] reminder_sent also missing');
            const { data: d3 } = await (() => {
              let q = (supabase as any)
                .from('doses')
                .select('id, patient_id, medication_name, dosage, time, date')
                .eq('status', 'SCHEDULED');
              if (filters.date)    q = q.eq('date', filters.date);
              if (filters.dateIn)  q = q.in('date', filters.dateIn);
              if (filters.timeGte) q = q.gte('time', filters.timeGte);
              if (filters.timeLte) q = q.lte('time', filters.timeLte);
              return q;
            })();
            return (d3 ?? []).map((d: any) => ({ ...d, notify_user_id: d.patient_id }));
          }
          console.error('[send-dose-reminders] query error:', e2.message);
          return [];
        }
        return (d2 ?? []).map((d: any) => ({ ...d, notify_user_id: d.patient_id }));
      }
      if (withReminderSent && error.message?.includes('reminder_sent')) {
        console.warn('[send-dose-reminders] reminder_sent missing — dedup disabled');
        return queryDoses(supabase, filters, false);
      }
    }
    console.error('[send-dose-reminders] query error:', error.message);
    return [];
  }
  // Ensure notify_user_id is always populated (null → patient_id)
  return (data ?? []).map((d: any) => ({
    ...d,
    notify_user_id: d.notify_user_id ?? d.patient_id,
  }));
}

/** Update a dose row; silently ignore column-not-found errors */
async function patchDose(supabase: ReturnType<typeof createClient>, id: string, patch: Record<string, unknown>) {
  await (supabase as any).from('doses').update(patch).eq('id', id);
}

// ── Main handler ──────────────────────────────────────────────────────────────

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });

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
        JSON.stringify({ error: 'VAPID keys not configured.' }),
        { status: 500, headers: CORS },
      );
    }

    const webpush = (await import('npm:web-push@3.6.7')).default;
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

    const { date, yesterday, timeStr: nowStr, minutesFromMidnight } = getItalyTime();

    // ── Helper: in-app notification + Web Push ────────────────────────────────
    async function notifyUser(userId: string, title: string, body: string, message: string): Promise<void> {
      await (supabase as any).from('user_notifications').insert({ user_id: userId, title, message, type: 'system', read: false });
      const { data: subs } = await (supabase as any).from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId);
      if (!subs?.length) return;
      const payload = JSON.stringify({ title, body, url: '/' });
      const expiredIds: string[] = [];
      await Promise.allSettled(subs.map((s: any) =>
        webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)
          .then(() => console.log('[notifyUser] push ✓', s.endpoint.slice(0, 50)))
          .catch((err: any) => {
            if (err?.statusCode === 410) {
              expiredIds.push(s.id);
            } else {
              console.error('[notifyUser] push FAILED', err?.statusCode,
                JSON.stringify(err?.body ?? err?.message ?? String(err)));
            }
          }),
      ));
      if (expiredIds.length) await (supabase as any).from('push_subscriptions').delete().in('id', expiredIds);
    }

    // ── Upcoming dose reminders ───────────────────────────────────────────────
    // TOLERANCE = 1 min so "exact time" and "X min before" fire precisely.
    // With a 1-minute cron (08_NOTIFICATION_CLEANUP.sql), ±1 min is always enough.
    const TOLERANCE = 1;
    const broadStartMins = minutesFromMidnight - TOLERANCE;
    const broadEndMins   = minutesFromMidnight + 60 + TOLERANCE;
    const candidateFilters: Parameters<typeof queryDoses>[1] = { date };
    if (broadStartMins >= 0)  candidateFilters.timeGte = minutesToTimeStr(broadStartMins);
    if (broadEndMins < 1440)  candidateFilters.timeLte = minutesToTimeStr(broadEndMins);

    const candidates = await queryDoses(supabase, candidateFilters);
    const upcoming   = candidates.filter((d: any) => {
      const offset     = d.reminder_minutes_before ?? 0;
      const notifyMins = ((timeToMins(d.time) - offset) + 1440) % 1440;
      const diff       = notifyMins - minutesFromMidnight;
      return diff >= -TOLERANCE && diff <= TOLERANCE;
    });

    // ── 2-hour missed doses (mark MISSED + notify patient + caregivers) ───────
    const missedToday     = minutesFromMidnight >= 120
      ? await queryDoses(supabase, { date, timeLte: minutesToTimeStr(minutesFromMidnight - 120) })
      : [];
    const missedYesterday = await queryDoses(supabase, { dateIn: [yesterday] });
    const allMissed       = [...missedToday, ...missedYesterday];

    // ── Early caregiver missed-dose alerts (per-connection delay) ─────────────
    // Query SCHEDULED doses from the past 1–119 minutes with caregiver_notified=false.
    // For each dose, check which caregivers' delay threshold has been exceeded.
    const earlyMissedCandidates: any[] = [];
    if (minutesFromMidnight >= 1) {
      const emStart = minutesToTimeStr(Math.max(0, minutesFromMidnight - 119));
      const emEnd   = minutesToTimeStr(minutesFromMidnight - 1);
      if (emStart <= emEnd) {
        // Use raw query to handle caregiver_notified column gracefully
        const { data: em } = await (supabase as any)
          .from('doses')
          .select('id, patient_id, medication_name, dosage, time, date, notify_user_id, caregiver_notified')
          .eq('status', 'SCHEDULED')
          .eq('date', date)
          .gte('time', emStart)
          .lte('time', emEnd)
          .eq('caregiver_notified', false);
        earlyMissedCandidates.push(...(em ?? []));
      }
    }

    let remindersSent = 0;
    let caregiverAlertsSent = 0;

    // Send dose reminders to notify_user_id (patient OR caregiver who added med)
    for (const dose of upcoming) {
      const offset       = dose.reminder_minutes_before ?? 0;
      const notifyTarget = dose.notify_user_id ?? dose.patient_id;
      const body = offset > 0
        ? `Tra ${offset} min: ${dose.medication_name} (${dose.dosage})`
        : `Adesso: ${dose.medication_name} (${dose.dosage})`;
      await notifyUser(notifyTarget, '💊 Promemoria Farmaco', body,
        `È il momento di prendere ${dose.medication_name} (${dose.dosage}).`);
      await patchDose(supabase, dose.id, { reminder_sent: true });
      remindersSent++;
    }

    // Mark long-overdue doses as MISSED, notify patient + caregivers
    for (const dose of allMissed) {
      await patchDose(supabase, dose.id, { status: 'MISSED', reminder_sent: true, caregiver_notified: true });
      await notifyUser(dose.patient_id, '⚠️ Dose Non Presa',
        `Hai saltato ${dose.medication_name} delle ${dose.time}`,
        `Non hai preso ${dose.medication_name} (${dose.dosage}) alle ${dose.time}. Apri l'app per aggiornare lo stato.`);
      const { data: conns } = await (supabase as any)
        .from('connections')
        .select('caregiver_id, patient_name, caregiver_missed_delay_minutes')
        .eq('patient_id', dose.patient_id);
      for (const conn of conns ?? []) {
        const pName = conn.patient_name ?? 'Il tuo assistito';
        await notifyUser(conn.caregiver_id,
          `⚠️ Dose Saltata — ${pName}`,
          `${pName} non ha preso ${dose.medication_name} delle ${dose.time}`,
          `${pName} non ha preso ${dose.medication_name} (${dose.dosage}) alle ${dose.time}. Controlla nel Caregiver Hub.`);
      }
      remindersSent++;
    }

    // Early caregiver alerts: notify caregivers whose delay threshold has elapsed
    for (const dose of earlyMissedCandidates) {
      const minsPastDue = minutesFromMidnight - timeToMins(dose.time);
      const { data: conns } = await (supabase as any)
        .from('connections')
        .select('caregiver_id, patient_name, caregiver_missed_delay_minutes')
        .eq('patient_id', dose.patient_id);

      let notifiedAny = false;
      for (const conn of conns ?? []) {
        const delay = conn.caregiver_missed_delay_minutes ?? 10;
        if (minsPastDue >= delay) {
          const pName = conn.patient_name ?? 'Il tuo assistito';
          await notifyUser(conn.caregiver_id,
            `⏰ Dose Non Confermata — ${pName}`,
            `${pName} non ha ancora confermato ${dose.medication_name} (${dose.time})`,
            `${pName} non ha ancora segnato come presa la dose di ${dose.medication_name} delle ${dose.time}. Controlla nel Caregiver Hub.`);
          notifiedAny = true;
          caregiverAlertsSent++;
        }
      }
      if (notifiedAny) {
        await patchDose(supabase, dose.id, { caregiver_notified: true });
      }
    }

    return new Response(JSON.stringify({
      success: true, remindersSent, caregiverAlertsSent,
      upcoming: upcoming.length, missed: allMissed.length,
      checkedAt: new Date().toISOString(), italyTime: nowStr, italyDate: date,
    }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
  } catch (err) {
    console.error('[send-dose-reminders]', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: CORS });
  }
});
  supabase: ReturnType<typeof createClient>,
  filters: { date?: string; dateIn?: string[]; timeGte?: string; timeLte?: string },
  withReminderSent = true,
): Promise<any[]> {
  let q = (supabase as any)
    .from('doses')
    .select('id, patient_id, medication_name, dosage, time, date, reminder_minutes_before')
    .eq('status', 'SCHEDULED');

  if (filters.date) q = q.eq('date', filters.date);
  if (filters.dateIn) q = q.in('date', filters.dateIn);
  if (filters.timeGte) q = q.gte('time', filters.timeGte);
  if (filters.timeLte) q = q.lte('time', filters.timeLte);
  if (withReminderSent) q = q.eq('reminder_sent', false);

  const { data, error } = await q;

  if (error) {
    if (withReminderSent && (error.code === '42703' || error.message?.includes('reminder_sent'))) {
      // Column doesn’t exist — run 07_DOSE_REMINDERS.sql to enable deduplication
      console.warn('[send-dose-reminders] reminder_sent column missing — deduplication disabled until SQL migration is run');
      return queryDoses(supabase, filters, false);
    }
    console.error('[send-dose-reminders] query error:', error.message);
    return [];
  }
  return data ?? [];
}

/** Update a dose row; silently ignore column-not-found errors */
async function patchDose(supabase: ReturnType<typeof createClient>, id: string, patch: Record<string, unknown>) {
  await (supabase as any).from('doses').update(patch).eq('id', id);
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
    async function notifyUser(userId: string, title: string, body: string, message: string): Promise<void> {
      await (supabase as any).from('user_notifications').insert({ user_id: userId, title, message, type: 'system', read: false });
      const { data: subs } = await (supabase as any).from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId);
      if (!subs?.length) return;
      const payload = JSON.stringify({ title, body, url: '/' });
      const expiredIds: string[] = [];
      await Promise.allSettled(subs.map((s: any) =>
        webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)
          .then(() => {
            console.log('[notifyUser] push sent ✓ to', s.endpoint.slice(0, 50));
          })
          .catch((err: any) => {
            if (err?.statusCode === 410) {
              // Subscription expired — clean it up
              expiredIds.push(s.id);
            } else {
              // Log every other error so it appears in Supabase function logs
              console.error('[notifyUser] push FAILED status=' + err?.statusCode,
                'body=' + JSON.stringify(err?.body ?? err?.message ?? String(err)));
            }
          }),
      ));
      if (expiredIds.length) await (supabase as any).from('push_subscriptions').delete().in('id', expiredIds);
    }

    // ── Upcoming doses ─────────────────────────────────────────────────────────
    //
    // Cron runs every minute (see 08_NOTIFICATION_CLEANUP.sql).
    // Each dose stores reminder_minutes_before (e.g. 10 → notify 10 min early).
    // Effective notify time = dose.time − reminder_minutes_before.
    //
    // Pre-filter: broad window [now-1, now+62] covers all offsets 0-60 min.
    // JS filter: exact ±1-minute check on the computed notify time handles
    // per-dose offsets precisely while keeping the DB scan narrow.
    //
    // IMPORTANT: broadEnd can cross midnight (e.g. at 23:05 → "00:07").
    // SQL string comparison treats "23:04" > "00:07", so the query would
    // return zero rows. We drop any bound that crosses midnight and rely on
    // the JS filter for precision.
    //
    // Tolerance is ±3 minutes so the function works correctly whether the
    // pg_cron schedule is every minute (08_NOTIFICATION_CLEANUP.sql) or the
    // legacy every-5-minutes schedule (07_DOSE_REMINDERS.sql). A 5-minute
    // cron fires at most 2.5 min away from any given dose time, so ±3 is
    // always enough. reminder_sent=true prevents duplicate notifications.
    const TOLERANCE = 3;
    const broadStartMins = minutesFromMidnight - TOLERANCE;
    const broadEndMins   = minutesFromMidnight + 60 + TOLERANCE; // 60 = max reminder offset
    const candidateFilters: Parameters<typeof queryDoses>[1] = { date };
    if (broadStartMins >= 0)  candidateFilters.timeGte = minutesToTimeStr(broadStartMins);
    if (broadEndMins < 1440)  candidateFilters.timeLte = minutesToTimeStr(broadEndMins);

    const candidates      = await queryDoses(supabase, candidateFilters);
    const upcoming        = candidates.filter((d: any) => {
      const offset     = d.reminder_minutes_before ?? 0;
      const notifyMins = ((timeToMins(d.time) - offset) + 1440) % 1440;
      const diff       = notifyMins - minutesFromMidnight;
      return diff >= -TOLERANCE && diff <= TOLERANCE;
    });

    const missedToday     = minutesFromMidnight >= 120
      ? await queryDoses(supabase, { date, timeLte: minutesToTimeStr(minutesFromMidnight - 120) })
      : [];
    const missedYesterday = await queryDoses(supabase, { dateIn: [yesterday] });
    const allMissed       = [...missedToday, ...missedYesterday];

    let remindersSent = 0;

    for (const dose of upcoming) {
      const offset = dose.reminder_minutes_before ?? 0;
      const body   = offset > 0
        ? `Tra ${offset} min: ${dose.medication_name} (${dose.dosage})`
        : `Adesso: ${dose.medication_name} (${dose.dosage})`;
      await notifyUser(dose.patient_id, '💊 Promemoria Farmaco', body, `È il momento di prendere ${dose.medication_name} (${dose.dosage}).`);
      await patchDose(supabase, dose.id, { reminder_sent: true });
      remindersSent++;
    }

    for (const dose of allMissed) {
      await patchDose(supabase, dose.id, { status: 'MISSED', reminder_sent: true });
      await notifyUser(dose.patient_id, '⚠️ Dose Non Presa', `Hai saltato ${dose.medication_name} delle ${dose.time}`, `Non hai preso ${dose.medication_name} (${dose.dosage}) alle ${dose.time}. Apri l'app per aggiornare lo stato.`);
      const { data: conns } = await (supabase as any).from('connections').select('caregiver_id, patient_name').eq('patient_id', dose.patient_id);
      for (const conn of conns ?? []) {
        const pName = conn.patient_name ?? 'Il tuo assistito';
        await notifyUser(conn.caregiver_id, `⚠️ Dose Saltata — ${pName}`, `${pName} non ha preso ${dose.medication_name} delle ${dose.time}`, `${pName} non ha preso ${dose.medication_name} (${dose.dosage}) alle ${dose.time}. Controlla nel Caregiver Hub.`);
      }
      remindersSent++;
    }

    return new Response(JSON.stringify({ success: true, remindersSent, upcoming: upcoming.length, missed: allMissed.length, checkedAt: new Date().toISOString(), italyTime: nowStr, italyDate: date }), { headers: { ...CORS, 'Content-Type': 'application/json' } });
  } catch (err) {
    console.error('[send-dose-reminders]', err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: CORS });
  }
});
