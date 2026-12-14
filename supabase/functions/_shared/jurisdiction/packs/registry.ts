/**
 * The pack registry (Edge / Deno runtime): every jurisdiction pack the platform
 * can read, keyed by code. `packChain` looks an organization up here.
 *
 * A pack is listed the moment it is authored, even while its CONFIRMATION is
 * null and it is inert, so the review surface and the tests can see it. Adding
 * a country is adding a line here and a data file beside it; nothing else in
 * the evaluator changes.
 */

import { packRegistry } from './packChain.ts';
import type { JurisdictionPack, PackCode } from './packTypes.ts';
import { US } from './us.ts';
import { US_CA } from './us-ca.ts';
import { US_FL } from './us-fl.ts';

export const JURISDICTION_PACKS: readonly JurisdictionPack[] = Object.freeze([US, US_CA, US_FL]);

export const JURISDICTION_PACK_REGISTRY: ReadonlyMap<PackCode, JurisdictionPack> =
  packRegistry(JURISDICTION_PACKS);
