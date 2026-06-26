
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Get these from your Supabase Dashboard -> Project Settings -> API
const rawUrl = (import.meta as any).env.VITE_SUPABASE_URL;
const rawKey = (import.meta as any).env.VITE_SUPABASE_ANON_KEY;

// Only use valid non-empty strings
const supabaseUrl = typeof rawUrl === 'string' && rawUrl.trim() !== '' ? rawUrl : null;
const supabaseKey = typeof rawKey === 'string' && rawKey.trim() !== '' ? rawKey : null;

let supabaseInstance: SupabaseClient | null = null;

export const getSupabase = (): SupabaseClient => {
  if (supabaseInstance) return supabaseInstance;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error('Supabase configuration missing. Please add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your AI Studio project settings.');
  }

  supabaseInstance = createClient(supabaseUrl, supabaseKey);
  return supabaseInstance;
};

// For backward compatibility while we refactor usage
export const supabase = (function() {
  if (!supabaseUrl || !supabaseKey) {
    console.warn('Supabase client initialized with missing credentials. Application may have limited functionality.');
    return null as any;
  }
  try {
    return createClient(supabaseUrl, supabaseKey);
  } catch (e) {
    console.error('Failed to initialize Supabase client:', e);
    return null as any;
  }
})();

