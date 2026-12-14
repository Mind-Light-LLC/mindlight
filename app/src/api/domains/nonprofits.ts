import api from '@api/client';
import { supabase } from '@lib/supabaseClient';

// Re-exported so consumers keep importing it from the domain module it serves.
export { PUBLIC_MAP_COLUMNS } from './nonprofitPublicColumns';
// Imported as well as re-exported, for the same reason stated at
// `fetchNonprofitMapPage` below: `listCuratedHomepageNonprofits` CALLS this, and
// a re-export creates no local binding.
import { PUBLIC_MAP_COLUMNS } from './nonprofitPublicColumns';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * NONPROFITS DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * All data access for the nonprofits table.
 * Includes resilient list fetch; discovery data is not persisted to localStorage.
 */

// ─── Internal Helpers ─────────────────────────────────────────────────

/**
 * The public map feed lives in `nonprofitsMapFeed.ts` (split 2026-08-20 for size;
 * see that file's header). Re-exported here so every existing import path, the
 * `@api` barrel included, keeps resolving exactly as before.
 */
export { NONPROFIT_MAP_PAGE_SIZE, fetchNonprofitMapPage } from './nonprofitsMapFeed';
// Imported as well as re-exported: `fetchAllNonprofits` below CALLS it, and a
// re-export creates no local binding.
import { fetchNonprofitMapPage } from './nonprofitsMapFeed';
export type { NonprofitMapPageFilters, OperatingScaleFilter } from './nonprofitsMapFeed';

/**
 * Projection for count-only reads of `nonprofits`.
 *
 * `select('*', { count: 'exact', head: true })` returns the same number, but the
 * star is not free: PostgREST emits `select "public"."nonprofits".*`, and once
 * anon holds column-level rather than table-level SELECT on this table, Postgres
 * rejects that with 42501 `permission denied for table nonprofits` instead of
 * returning a count. Verified live against `public.nonprofit_team`, which is
 * already in that state. A single granted column is enough for `count`, and
 * `head: true` means no row body is transferred either way.
 *
 * See supabase/migrations/20260805011044_narrow_anon_read_on_nonprofits.sql.
 */
const COUNT_ONLY_COLUMN = 'id';
const PUBLIC_VERIFIED_STATUSES = ['document_verified', 'fully_verified'];

/**
 * Core fetch logic: paginate through ALL active nonprofits.
 * Wrapped by the resilience layer in listNonprofits().
 */
async function fetchAllNonprofits() {
  if (!supabase) {
    console.warn('Supabase not configured.');
    return [];
  }

  let allData = [];
  let from = 0;
  let pageSize = 500;
  let hasMore = true;
  let consecutiveErrors = 0;
  const MAX_CONSECUTIVE_ERRORS = 2;

  while (hasMore && consecutiveErrors < MAX_CONSECUTIVE_ERRORS) {
    try {
      const data = await fetchNonprofitMapPage(from, pageSize);
      consecutiveErrors = 0;
      allData = allData.concat(data || []);

      if (!data || data.length < pageSize) {
        hasMore = false;
      } else {
        from += pageSize;
      }
    } catch (error) {
      consecutiveErrors++;
      console.warn(
        `Page fetch failed (${consecutiveErrors}/${MAX_CONSECUTIVE_ERRORS}):`,
        error.message,
      );

      if (pageSize > 100 && consecutiveErrors >= 1) {
        pageSize = 100;
        console.info('📉 Reducing page size to 100 for better reliability');
        consecutiveErrors = 0;
        continue;
      }

      if (allData.length > 0) {
        console.warn('⚠️ Returning partial data due to connection issues');
        break;
      }

      throw error;
    }
  }

  console.info(`✅ Loaded ${allData.length} nonprofits successfully`);
  return allData;
}

// ─── Public API ───────────────────────────────────────────────────────

/**
 * List all nonprofits with retries + circuit breaker. Does not use localStorage (map is always network-backed).
 */
export async function listNonprofits() {
  const { data, error } = await api.fetchResilient(fetchAllNonprofits, {
    maxRetries: 5,
    useCache: false,
  });

  if (error) throw error;
  return data;
}

/**
 * Curated homepage fetch — returns only the top N nonprofits by `is_priority` +
 * `quality_score`. Used to render the hero globe's first wave of markers in <1s
 * instead of waiting for the full paginated list (which can be 2,000+ rows).
 *
 * The same ordering as `fetchNonprofitsPage` is preserved so the same orgs that
 * sit at the top of the standalone /map also lead the homepage reveal — donors
 * see the strongest-signal nonprofits first regardless of which surface they
 * land on. The full set still loads in the background via `listNonprofits()`.
 */
export async function listCuratedHomepageNonprofits(limit: number = 25) {
  // WAS `select('*')`, and that stopped working for anonymous visitors.
  //
  // The old comment here argued FOR the star: "a lean column list breaks the
  // moment any column is renamed or removed". That was true when it was written
  // and is now exactly backwards. Migration 20260815 narrowed the anon grant on
  // `public.nonprofits` to precisely PUBLIC_MAP_COLUMNS. PostgREST expands
  // `select=*` to every column, anon may not read all of them, and Postgres
  // refuses the WHOLE query with 42501 rather than returning the readable
  // subset. So the star is now the one form that cannot work.
  //
  // Observed on production 2026-08-22: three failed requests per /map load,
  // `permission denied for table nonprofits`. It failed silently because the
  // caller is react-query with `placeholderData`, so the stale committed
  // snapshot in `curatedHomepageNonprofits.rows.json` kept rendering and the
  // map still drew markers from the separate, already-narrowed feed. The only
  // outward sign was seven broken logos, from dead clearbit URLs frozen into
  // that June snapshot.
  //
  // The narrowing pass converted `fetchNonprofitMapPage` and missed this call,
  // which reads the same table for the same public surface through the same
  // transform pipeline. It gets the same allowlist.
  //
  // `options.select` is applied by ApiClient BEFORE the builder runs, so this
  // must NOT also call `.select()`: a second one chains a duplicate rather than
  // replacing the default.
  const { data, error } = await api.query(
    'nonprofits_public',
    (q: any) =>
      q
        .eq('status', 'active')
        .not('latitude', 'is', null)
        .not('longitude', 'is', null)
        .order('is_priority', { ascending: false })
        .order('quality_score', { ascending: false })
        .order('name', { ascending: true })
        .limit(limit),
    { select: PUBLIC_MAP_COLUMNS },
  );
  if (error) throw error;
  return data ?? [];
}

/**
 * @deprecated The nonprofit list is no longer cached in localStorage; always false.
 */
export function hasCachedNonprofits() {
  return false;
}

/**
 * @deprecated The nonprofit list is no longer cached in localStorage; always empty.
 */
export function getCachedNonprofits() {
  return [];
}

/**
 * Fetch a single nonprofit by ID.
 */
export async function getNonprofitById(id) {
  const { data, error } = await api.get('nonprofits', id);
  if (error) throw error;
  return data;
}

/**
 * Update a nonprofit record.
 * Returns { data, error } to match the expected API contract.
 */
export async function updateNonprofit(id, patch) {
  return api.update('nonprofits', id, patch);
}

/**
 * Resolve a private search code to the nonprofit id it reveals.
 * Returns null when the code matches nothing. Backed by the
 * reveal_hidden_nonprofit SECURITY DEFINER RPC.
 */
export async function revealHiddenNonprofit(code: string) {
  const { data } = await api.rpc('reveal_hidden_nonprofit', { code });
  return data ?? null;
}

/**
 * Fetch total count of ALL active nonprofits in the database.
 * Ignores the website_url filter to show full dataset scale.
 */
export async function fetchTotalNonprofitCount() {
  const { error } = await api.query('nonprofits_public', (q: any) => q.eq('status', 'active'), {
    select: COUNT_ONLY_COLUMN,
    count: 'exact',
  });

  if (error) {
    console.warn('Failed to fetch total count:', error.message);
    return 0;
  }

  // The query helper returns data, but we want the count only.
  // For count-only queries, use the supabase client directly via api.supabase
  try {
    const { count: exactCount, error: countError } = await api.supabase
      .from('nonprofits_public')
      .select(COUNT_ONLY_COLUMN, { count: 'exact', head: true })
      .eq('status', 'active');

    if (countError) throw countError;
    return exactCount;
  } catch {
    return 0;
  }
}

/**
 * Public data-coverage stats for the "Our Data" marketing surface.
 *
 * `verified` mirrors the public_map_items definition: verification_status in
 * (document_verified, fully_verified). `embedding_v3` is not in anon's column
 * grant, so the embedded count comes from public_data_embedding_count(), a
 * SECURITY DEFINER count-only RPC (20260924225421). If that RPC is absent the
 * count reads 0, it does not throw. Counts read the projection view, which lists
 * active orgs only, so `total` is the published count (a signed-in base-table
 * count would be narrowed to the caller's own orgs).
 */
export async function fetchPublicDataStats() {
  const { count: total } = await api.supabase
    .from('nonprofits_public')
    .select(COUNT_ONLY_COLUMN, { count: 'exact', head: true });
  const { count: verified } = await api.supabase
    .from('nonprofits_public')
    .select(COUNT_ONLY_COLUMN, { count: 'exact', head: true })
    .in('verification_status', PUBLIC_VERIFIED_STATUSES);
  const { count: geocoded } = await api.supabase
    .from('nonprofits_public')
    .select(COUNT_ONLY_COLUMN, { count: 'exact', head: true })
    .not('latitude', 'is', null);
  const embedded = await api.supabase.rpc('public_data_embedding_count');
  return {
    total: total || 0,
    verified: verified || 0,
    geocoded: geocoded || 0,
    withEmbeddings: !embedded.error && typeof embedded.data === 'number' ? embedded.data : 0,
  };
}

/**
 * Resolve a user's nonprofit ID from their admin record OR volunteer record.
 */
export async function resolveNonprofitId(userId) {
  // 1. Check nonprofit_admins first
  const { data: adminData, error: adminError } = await api.supabase
    .from('nonprofit_admins')
    .select('nonprofit_id')
    .eq('user_id', userId)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle();

  if (adminError) {
    console.error('[resolveNonprofitId] Admin query error:', adminError);
  }
  if (adminData?.nonprofit_id) {
    return adminData.nonprofit_id;
  }

  // 2. Fallback: check nonprofit_volunteers
  const { data: volData, error: volError } = await api.supabase
    .from('nonprofit_volunteers')
    .select('nonprofit_id')
    .eq('user_id', userId)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle();

  if (volError) {
    console.error('[resolveNonprofitId] Volunteer query error:', volError);
  }
  if (volData?.nonprofit_id) return volData.nonprofit_id;

  // 3. Last fallback: check nonprofit_team
  const { data: teamData, error: teamError } = await api.supabase
    .from('nonprofit_team')
    .select('nonprofit_id')
    .eq('profile_id', userId)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle();

  if (teamError) {
    console.error('[resolveNonprofitId] Team query error:', teamError);
  }
  return teamData?.nonprofit_id || null;
}

// ─── CRUD (formerly in dashboardApi) ──────────────────────────────────

/**
 * Fetch a nonprofit by ID (thin delegate to api.get).
 */
export function getNonprofit(id) {
  return api.get('nonprofits', id);
}

/**
 * Update a nonprofit by filters (no .single()).
 */
export function updateNonprofitWhere(filters, data) {
  return api.updateWhere('nonprofits', filters, data);
}

/**
 * Upsert a nonprofit record.
 */
export function upsertNonprofit(data, onConflict) {
  return api.upsert('nonprofits', data, onConflict);
}

/**
 * Query nonprofits with a custom builder function.
 */
export function queryNonprofits(builder) {
  return api.query('nonprofits', builder);
}

/**
 * Query nonprofit_team with a custom builder function.
 */
export function queryTeam(builder) {
  return api.query('nonprofit_team', builder);
}

/**
 * List custom features for a nonprofit.
 */
export function listCustomFeatures(nonprofitId: string) {
  return api.list('custom_features', { nonprofit_id: nonprofitId });
}

/**
 * Manage programs via edge function.
 */
export function managePrograms(params) {
  // Strip 'action' to prevent overriding the router action key.
  // Normalize legacy 'nonprofit_id' → 'nonprofitId' for the edge function.
  const { action, nonprofit_id, ...rest } = params;
  const normalized = {
    ...rest,
    nonprofitId: rest.nonprofitId || nonprofit_id,
    // Map legacy 'action' values to 'programAction' if programAction isn't set
    programAction: rest.programAction || action,
  };
  return api.invoke('nonprofit-api', { action: 'manage-programs', ...normalized });
}

export default {
  listNonprofits,
  hasCachedNonprofits,
  getCachedNonprofits,
  getNonprofitById,
  getNonprofit,
  updateNonprofit,
  updateNonprofitWhere,
  upsertNonprofit,
  revealHiddenNonprofit,
  fetchTotalNonprofitCount,
  resolveNonprofitId,
  queryNonprofits,
  queryTeam,
  listCustomFeatures,
  managePrograms,
};
