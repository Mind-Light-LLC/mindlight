/**
 * World Lens adapters: one per publisher, plus the cache that fronts them.
 *
 * Wiring them into the registry's seams is `configureWorldLensSources`'s job
 * at boot (WL-02B), not this barrel's; nothing here runs on import.
 */

export { fetchJsonWith } from './http.ts';
export type { FetchJson, JsonResult } from './http.ts';
export { worldBankSource } from './worldBank.ts';
export type { WorldBankOptions } from './worldBank.ts';
export { parseSdmx, unicefSource } from './unicef.ts';
export { parseWpp, unWppSource } from './unWpp.ts';
export type { WppOptions } from './unWpp.ts';
export { HAPI_PAGE, fetchAllPages, hapiPlaces, hapiPovertySource } from './hdxHapi.ts';
export type { HapiOptions } from './hdxHapi.ts';
export { CACHE_TABLE, cachedSource } from './cache.ts';
export type { CacheDb, CacheOptions, CacheSelect } from './cache.ts';
