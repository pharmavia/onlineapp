
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta as any).env.VITE_SUPABASE_URL;
const rawKey = (import.meta as any).env.VITE_SUPABASE_ANON_KEY;

// Trim both for null-check AND store the trimmed value so whitespace from Vercel env vars doesn't corrupt the URL
const supabaseUrl = typeof rawUrl === 'string' && rawUrl.trim() !== '' ? rawUrl.trim() : null;
const supabaseKey = typeof rawKey === 'string' && rawKey.trim() !== '' ? rawKey.trim() : null;

let supabaseInstance: SupabaseClient | null = null;

export const getSupabase = (): SupabaseClient => {
  if (supabaseInstance) return supabaseInstance;
  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Database non configurato. Aggiungi VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY nelle variabili ambiente Vercel.');
  }
  supabaseInstance = createClient(supabaseUrl, supabaseKey);
  return supabaseInstance;
};

export const supabase: SupabaseClient = (() => {
  if (!supabaseUrl || !supabaseKey) {
    // Return a proxy that throws a user-friendly error on any call
    const missingMsg = 'Database non configurato. Verifica le variabili ambiente su Vercel (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) e ridistribuisci.';
    const handler: ProxyHandler<object> = {
      get: (_t, prop) => {
        if (prop === 'then') return undefined; // prevent Promise auto-resolution
        return new Proxy(() => {}, {
          apply: () => { throw new Error(missingMsg); },
          get: (_t2, _p2) => new Proxy(() => {}, handler as any)
        });
      }
    };
    return new Proxy({}, handler) as any;
  }
  try {
    return createClient(supabaseUrl, supabaseKey);
  } catch (e) {
    console.error('Failed to initialize Supabase client:', e);
    throw e;
  }
})();
