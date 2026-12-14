/**
 * The shared lists a staged Phil tool must appear in, derived from the
 * declarations (cell F3). Each hand list keeps its pre-F3 entries and appends
 * what these functions return, so a tool an area cell declares reaches the
 * LAM allowlist, the risk policy, the relationship gate, a tool pack and the
 * write gate with no edit outside its area file.
 *
 * Only tools outside `PRE_F3_TOOL_NAMES` are derived here; the pre-F3 tools
 * keep their hand-list entries. Defaults fail closed (see `types.ts`). Each
 * function takes the declarations as an optional argument so tests can feed
 * synthetic ones.
 * Pure. No `any`, no em dashes.
 */

import type { Capability } from '../../../world-model/registry/types.ts';
import type { PillarId } from '../../../philV3/agent/pillarRouter.ts';
import type { PackName } from '../../../philV3/toolPacks/packs.ts';
import { PHIL_TOOL_DECLS } from '../mod.ts';
import type { PhilToolDecl, PhilToolRisk } from '../types.ts';
import { PRE_F3_TOOL_NAMES } from './preF3.ts';

/** The pack a pillar's tools join when the decl names none. Unlisted pillars give none. */
// prettier-ignore
export const PILLAR_DEFAULT_PACK: Readonly<Partial<Record<PillarId, PackName>>> = {
  grants: 'grants', compliance: 'grants', finance: 'finances', donors: 'finances',
  programs: 'programs', campaigns: 'programs', events: 'programs', connectors: 'connectors',
};

/** Declarations whose shared-list entries come from their own fields. */
export function derivedDecls(): PhilToolDecl[] {
  return PHIL_TOOL_DECLS.filter((decl) => !PRE_F3_TOOL_NAMES.has(decl.name));
}

export function declRisk(decl: PhilToolDecl): PhilToolRisk {
  return decl.risk ?? 'commits_on_approve';
}

/** The declared pack, else the first pillar's default pack, else null (never offered). */
export function declPack(decl: PhilToolDecl): PackName | null {
  if (decl.pack) return decl.pack;
  for (const pillar of decl.pillars ?? []) {
    const pack = PILLAR_DEFAULT_PACK[pillar];
    if (pack) return pack;
  }
  return null;
}

/** Names the LAM allowlist adds: every derived declaration. */
export function derivedAllowlistNames(decls: readonly PhilToolDecl[] = derivedDecls()): string[] {
  return decls.map((decl) => decl.name);
}

/** Names the risk policy holds to `commits_on_approve`. */
export function derivedCommitNames(decls: readonly PhilToolDecl[] = derivedDecls()): string[] {
  return decls.filter((decl) => declRisk(decl) === 'commits_on_approve').map((decl) => decl.name);
}

/** Staging floors the relationship gate adds. `unrestricted` adds none; absent is 0. */
export function derivedStageTiers(
  decls: readonly PhilToolDecl[] = derivedDecls(),
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const decl of decls) {
    const tier = decl.stageTier ?? 0;
    if (tier !== 'unrestricted') out[decl.name] = tier;
  }
  return out;
}

/** Tools a pack adds, in declaration order. */
export function derivedPackTools(
  pack: PackName,
  decls: readonly PhilToolDecl[] = derivedDecls(),
): string[] {
  return decls.filter((decl) => declPack(decl) === pack).map((decl) => decl.name);
}

/** Write-gate grants a feature adds, in declaration order. */
export function derivedGateWrites(
  feature: string,
  decls: readonly PhilToolDecl[] = derivedDecls(),
): Array<{ action: string; level: 'auto' | 'approve' | 'confirm' }> {
  return decls.flatMap((decl) =>
    decl.gate?.feature === feature ? [{ action: decl.name, level: decl.gate.level }] : [],
  );
}

/**
 * Edit capabilities declared after F3. Tests that pin catalog counts add these,
 * so a new declaration never needs a hand-edited number.
 */
export function derivedCapabilities(decls: readonly PhilToolDecl[] = derivedDecls()): Capability[] {
  return decls.flatMap((decl) => (decl.capability ? [decl.capability] : []));
}

/** Tools declared after F3 with `offered: true`. `offered: false` passes every list unoffered. */
export function derivedOfferedNames(decls: readonly PhilToolDecl[] = derivedDecls()): string[] {
  return decls.filter((decl) => decl.offered === true).map((decl) => decl.name);
}
