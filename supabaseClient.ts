
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta as any).env.VITE_SUPABASE_URL;
const rawKey = (import.meta as any).env.VITE_SUPABASE_ANON_KEY;

// Trim both for null-check AND store the trimmed value so whitespace from
// Vercel env var settings can't produce an invalid fetch URL ("INVALID VALUE").
const supabaseUrl = typeof rawUrl === 'string' && rawUrl.trim() !== '' ? rawUrl.trim() : null;
const supabaseKey = typeof rawKey === 'string' && rawKey.trim() !== '' ? rawKey.trim() : null;

let supabaseInstance: SupabaseClient | null = null;
let supabaseNonPersistentInstance: SupabaseClient | null = null;

const missingMsg = 'Database non configurato. Verifica le variabili ambiente su Vercel (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY) e ridistribuisci.';

const makeMissingProxy = (): any => {
  const handler: ProxyHandler<object> = {
    get: (_t, prop) => {
      if (prop === 'then') return undefined;
      return new Proxy(() => {}, {
        apply: () => { throw new Error(missingMsg); },
        get: () => makeMissingProxy()
      });
    }
  };
  return new Proxy({}, handler);
};

export const getSupabase = (): SupabaseClient => {
  if (supabaseInstance) return supabaseInstance;
  if (!supabaseUrl || !supabaseKey) throw new Error(missingMsg);
  supabaseInstance = createClient(supabaseUrl, supabaseKey);
  return supabaseInstance;
};

export const getSupabaseNonPersistent = (): SupabaseClient => {
  if (supabaseNonPersistentInstance) return supabaseNonPersistentInstance;
  if (!supabaseUrl || !supabaseKey) throw new Error(missingMsg);
  supabaseNonPersistentInstance = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false }
  });
  return supabaseNonPersistentInstance;
};

export const supabase: SupabaseClient = (() => {
  if (!supabaseUrl || !supabaseKey) {
    console.warn('[Pharmavia] ' + missingMsg);
    return makeMissingProxy() as SupabaseClient;
  }
  try {
    return createClient(supabaseUrl, supabaseKey);
  } catch (e) {
    console.error('[Pharmavia] Failed to init Supabase client:', e);
    throw e;
  }
})();
