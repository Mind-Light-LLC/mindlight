/**
 * Pack chain resolution (Edge / Deno runtime).
 *
 * Which packs govern an organization is DERIVED at read time from what the org
 * row already carries (`jurisdiction_code`, stamped at workspace creation, and
 * `state`), never stamped as a list. Decided 2026-09-14. A stamped array goes
 * stale the day an org moves or a subdivision pack lands; a derived chain picks
 * up a new pack for the whole fleet the moment it is registered. The only thing
 * stored is the DECISION each evaluation made, on the governed action row, with
 * the pack versions it read.
 *
 * How a country names its subdivisions is DATA on the country pack
 * (`subdivisionPattern`), not a table in this file: the US declares a
 * two-letter state, Canada will declare a province, and a country with no
 * nested packs declares null. Nothing here is per-country code.
 *
 * Order is parent first, so a consumer walking the chain sees the country's
 * law before the state's overlay. `packChain` never throws: an org whose
 * country has no pack gets an empty chain, and the evaluator abstains on it.
 */

import type { JurisdictionPack, PackCode } from './packTypes.ts';

export interface ChainInput {
  readonly jurisdictionCode: string | null | undefined;
  /** The org row's `state`. Case and padding are tolerated. */
  readonly state: string | null | undefined;
}

function normalise(value: string | null | undefined): string {
  return (value ?? '').trim().toUpperCase();
}

/** The country code the input resolves to, or null when it carries none. */
export function countryCode(input: ChainInput): PackCode | null {
  const code = normalise(input.jurisdictionCode);
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

/**
 * `US` plus `ca` -> `US-CA`. Null when the country pack is absent, declares no
 * subdivision scheme, or the state does not fit it. A null here is not an
 * error: it means the chain stops at the country.
 */
export function subdivisionCode(
  input: ChainInput,
  registry: ReadonlyMap<PackCode, JurisdictionPack>,
): PackCode | null {
  const country = countryCode(input);
  if (!country) return null;
  const source = registry.get(country)?.subdivisionPattern ?? null;
  const state = normalise(input.state);
  if (source === null || state.length === 0 || !new RegExp(source).test(state)) return null;
  return `${country}-${state}`;
}

/**
 * The packs that govern this org, parent first: `[US, US-FL]`. A missing
 * subdivision pack yields the country alone; a missing country pack yields
 * an empty chain. A subdivision pack whose parent is not in the registry is
 * skipped rather than returned orphaned, because an overlay with no base is
 * not a jurisdiction.
 */
export function packChain(
  input: ChainInput,
  registry: ReadonlyMap<PackCode, JurisdictionPack>,
): JurisdictionPack[] {
  const country = countryCode(input);
  if (!country) return [];
  const base = registry.get(country);
  if (!base) return [];
  const chain = [base];
  const subdivision = subdivisionCode(input, registry);
  const overlay = subdivision ? registry.get(subdivision) : undefined;
  if (overlay && overlay.parent === base.code) chain.push(overlay);
  return chain;
}

/** The most specific code in a chain, the one stamped on the decision. */
export function mostSpecificCode(chain: readonly JurisdictionPack[]): PackCode | null {
  return chain.length === 0 ? null : chain[chain.length - 1].code;
}

/** Build the registry map data packs are looked up in. Duplicate codes throw. */
export function packRegistry(
  packs: readonly JurisdictionPack[],
): ReadonlyMap<PackCode, JurisdictionPack> {
  const map = new Map<PackCode, JurisdictionPack>();
  for (const pack of packs) {
    if (map.has(pack.code)) throw new Error(`duplicate jurisdiction pack ${pack.code}`);
    map.set(pack.code, pack);
  }
  return map;
}
