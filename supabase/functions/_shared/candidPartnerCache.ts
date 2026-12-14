type CacheSupabase = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (
        column: string,
        value: string,
      ) => {
        maybeSingle: () => Promise<{
          data: { payload: unknown; expires_at: string } | null;
          error: unknown;
        }>;
      };
    };
    upsert: (
      row: Record<string, unknown>,
      options: { onConflict: string },
    ) => Promise<{ error: unknown }>;
  };
};

const dayUtc = () => {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};

export async function shortHash16(input: string): Promise<string> {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(input));
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return hex.slice(0, 16);
}

export const candidCacheDayUtc = dayUtc;

export function buildCandidCacheKey(parts: {
  nonprofitId: string;
  kind: 'grants' | 'news';
  day: string;
  queryHash: string;
  einKey: string;
}): string {
  return `candid:${parts.kind}:${parts.nonprofitId}:${parts.day}:${parts.queryHash}:${parts.einKey}`;
}

export function candidCacheExpiresAtUtcDayEnd(): string {
  const now = new Date();
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0),
  );
  return end.toISOString();
}

export async function readCandidPartnerCache(
  supabase: CacheSupabase,
  cacheKey: string,
): Promise<unknown | null> {
  try {
    const { data, error } = await supabase
      .from('phil_candid_partner_cache')
      .select('payload, expires_at')
      .eq('cache_key', cacheKey)
      .maybeSingle();

    if (error || !data) return null;
    const exp = Date.parse(String(data.expires_at));
    if (!Number.isFinite(exp) || exp <= Date.now()) return null;
    return data.payload;
  } catch {
    return null;
  }
}

export async function writeCandidPartnerCache(
  supabase: CacheSupabase,
  row: { cacheKey: string; nonprofitId: string; payload: unknown },
): Promise<void> {
  try {
    await supabase.from('phil_candid_partner_cache').upsert(
      {
        cache_key: row.cacheKey,
        nonprofit_id: row.nonprofitId,
        payload: row.payload,
        expires_at: candidCacheExpiresAtUtcDayEnd(),
      },
      { onConflict: 'cache_key' },
    );
  } catch {
    /* best-effort */
  }
}
