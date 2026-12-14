/**
 * Wire the World Lens seams once per isolate.
 *
 * `ensureWorldLens(db)` configures the three seams the verbs read through:
 *
 *   places      the country index (Natural Earth bounds, `places/`)
 *   indicators  World Bank, World Bank PIP, UNICEF, HDX HAPI and UN WPP, each
 *               fronted by the read-through cache over `world_indicator_cache`
 *   presence    the public directory reader (`presence.ts`)
 *
 * Idempotent and cheap after the first call, so both entry points (the `mcp`
 * function and Phil's aware runner) call it on the request path rather than
 * at import, where a module-load failure would take the whole function down.
 * Tests reconfigure the seams themselves and never call this.
 *
 * Configuration, not secrets: HDX_HAPI_APP_IDENTIFIER is the base64
 * "name:email" HAPI asks callers to send; UN_WPP_API_TOKEN is the portal's
 * bearer token. Absent, the matching adapter answers `no_data` naming what is
 * missing. Neither value is logged or returned.
 *
 * No `any`. No em dashes.
 */

import {
  type CacheDb,
  cachedSource,
  fetchJsonWith,
  hapiPovertySource,
  unicefSource,
  unWppSource,
  worldBankSource,
} from './adapters/mod.ts';
import { countryPlaceIndex } from './places/countryPlaces.ts';
import { NONPROFITS_BY_COUNTRY } from './presence.ts';
import { configureWorldLensSources, type WorldIndicatorSource } from './sources.ts';

export type WorldLensBootState = {
  wired: boolean;
  hapi: 'configured' | 'missing';
  unWpp: 'configured' | 'missing';
};

let state: WorldLensBootState = { wired: false, hapi: 'missing', unWpp: 'missing' };

function readEnv(name: string): string | null {
  try {
    const value = Deno.env.get(name);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

/** What the last boot found, for a health line. Never the values themselves. */
export function worldLensBootState(): WorldLensBootState {
  return state;
}

/**
 * The service-role client, typed by the one thing the cache needs from it. The
 * supabase-js builder is thenable (PromiseLike) where `CacheDb` names a
 * Promise; both are awaited the same way, so the narrowing below is a type
 * restatement, not a behaviour change.
 */
export type WorldLensDb = {
  from(table: string): {
    select(columns: string): unknown;
    upsert(rows: Record<string, unknown>[], options: { onConflict: string }): unknown;
  };
};

export function ensureWorldLens(db: WorldLensDb, fetchImpl: typeof fetch = fetch): void {
  if (state.wired) return;
  const fetchJson = fetchJsonWith(fetchImpl);
  const appIdentifier = readEnv('HDX_HAPI_APP_IDENTIFIER');
  const token = readEnv('UN_WPP_API_TOKEN');
  const cacheDb = db as unknown as CacheDb;
  const cached = (source: WorldIndicatorSource) => cachedSource(source, { db: cacheDb });

  configureWorldLensSources({
    places: countryPlaceIndex(),
    indicators: {
      world_bank: cached(worldBankSource({ fetchJson, id: 'world_bank' })),
      world_bank_pip: cached(worldBankSource({ fetchJson, id: 'world_bank_pip' })),
      unicef: cached(unicefSource(fetchJson)),
      hdx_hapi: cached(hapiPovertySource({ fetchJson, appIdentifier })),
      un_wpp: cached(unWppSource({ fetchJson, token })),
    },
    presence: NONPROFITS_BY_COUNTRY,
  });
  state = {
    wired: true,
    hapi: appIdentifier ? 'configured' : 'missing',
    unWpp: token ? 'configured' : 'missing',
  };
}

/** Tests only: forget the wiring so the next `ensureWorldLens` runs again. */
export function resetWorldLensBoot(): void {
  state = { wired: false, hapi: 'missing', unWpp: 'missing' };
}
