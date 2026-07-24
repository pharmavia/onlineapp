// Supabase Edge Function: verify-admin-pin
// Checks the submitted PIN against ADMIN_SECRET_PIN stored as a Supabase secret.
// The PIN never appears in the client bundle.
//
// Deploy: supabase functions deploy verify-admin-pin
// Set secret: supabase secrets set ADMIN_SECRET_PIN=your_pin_here
//   or via Supabase Dashboard → Settings → Edge Function Secrets

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1"

function corsHeaders(origin: string | null) {
  const siteUrl = (globalThis as any).Deno.env.get('SITE_URL') ?? '';
  const allowed = new Set([
    ...(siteUrl ? [siteUrl] : []),
    'http://localhost:5173',
    'http://localhost:3000',
  ]);
  const allowedOrigin = origin && allowed.has(origin) ? origin : (siteUrl || 'http://localhost:5173');
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Vary': 'Origin',
  };
}

// Simple in-memory rate limiter (resets on cold start, ~5 min warm window)
const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000; // 5 minutes

serve(async (req) => {
  const origin = req.headers.get('Origin');
  const CORS = corsHeaders(origin);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: CORS })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ valid: false, error: 'Method not allowed' }), {
      status: 405, headers: { ...CORS, 'Content-Type': 'application/json' }
    })
  }

  // Rate limiting by IP
  const ip = req.headers.get('x-forwarded-for') ?? req.headers.get('cf-connecting-ip') ?? 'unknown';
  const now = Date.now();
  const entry = attempts.get(ip);
  if (entry && now < entry.resetAt) {
    if (entry.count >= MAX_ATTEMPTS) {
      return new Response(JSON.stringify({ valid: false, error: 'Too many attempts. Try again in 5 minutes.' }), {
        status: 429, headers: { ...CORS, 'Content-Type': 'application/json' }
      })
    }
    entry.count++;
  } else {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  }

  let body: { pin?: string };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ valid: false }), {
      status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
    })
  }

  const { pin } = body;
  if (!pin || typeof pin !== 'string' || pin.length > 20) {
    return new Response(JSON.stringify({ valid: false }), {
      status: 400, headers: { ...CORS, 'Content-Type': 'application/json' }
    })
  }

  // The expected PIN lives only as a Supabase secret — never in client code
  const expectedPin = (globalThis as any).Deno.env.get('ADMIN_SECRET_PIN');
  if (!expectedPin) {
    console.error('ADMIN_SECRET_PIN secret is not set');
    return new Response(JSON.stringify({ valid: false, error: 'Server misconfiguration' }), {
      status: 500, headers: { ...CORS, 'Content-Type': 'application/json' }
    })
  }

  const valid = pin === expectedPin;

  // On success, clear the rate limit counter for this IP
  if (valid) attempts.delete(ip);

  return new Response(JSON.stringify({ valid }), {
    status: 200, headers: { ...CORS, 'Content-Type': 'application/json' }
  })
})
