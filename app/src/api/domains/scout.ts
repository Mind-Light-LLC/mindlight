import { supabase } from '@lib/supabaseClient';

async function invokeScout(payload: Record<string, unknown>) {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    return {
      data: null,
      error: new Error('Supabase environment variables are missing.'),
    };
  }

  if (!supabase) {
    return {
      data: null,
      error: new Error('Supabase client is not configured.'),
    };
  }

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const response = await fetch(`${supabaseUrl}/functions/v1/scout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token || anonKey}`,
        apikey: anonKey,
        'x-client-info': 'mindlight-web',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error || data?.message || 'Scout request failed.');
    }

    return { data, error: null };
  } catch (error) {
    return { data: null, error };
  }
}

export const scoutApi = {
  /**
   * `deep` opts into the grounded web-search pass. Leave it off for typeahead:
   * the registry pass answers in about a second, the grounded pass has been
   * measured at 18s. Pass `deep: true` only behind an explicit user action.
   */
  search: (query: string, limit = 8, { deep = false }: { deep?: boolean } = {}) =>
    invokeScout({
      task: 'search',
      query,
      limit,
      deep,
    }),

  create: (organization: object, candidate: object | null = null) =>
    invokeScout({
      task: 'create',
      organization,
      candidate,
    }),
};
