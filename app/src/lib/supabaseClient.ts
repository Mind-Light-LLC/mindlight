import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Supabase environment variables are missing! Check your .env file.');
}

// Under the Vitest test runner the auth auto-refresh ticker (a setInterval) and
// session detection keep the Node event loop alive, so `vitest run` never exits
// and the coverage gate hangs until its 20-minute timeout. Disable session
// persistence + auto-refresh under test only; production and dev are unchanged.
const isTestEnv = import.meta.env.MODE === 'test';

export const supabase: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: !isTestEnv,
          autoRefreshToken: !isTestEnv,
          detectSessionInUrl: !isTestEnv,
        },
        global: {
          headers: {
            'x-client-info': 'mindlight-web',
          },
        },
        db: {
          schema: 'public',
        },
        // Realtime configuration for better connection stability
        realtime: {
          params: {
            eventsPerSecond: 10,
          },
        },
      })
    : null;

export const isSupabaseConfigured = () => !!supabase;
