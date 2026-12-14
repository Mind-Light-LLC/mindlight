/**
 * The union of every Phil tool declaration, and the lists derived from it.
 *
 * Area order matters only where order is visible: surface writes are appended
 * to a surface in this order (programs before campaigns keeps the public
 * profile's writes in their original order). Everything else is a lookup.
 * Pure. No `any`, no em dashes.
 */

import type { Capability } from '../../world-model/registry/types.ts';
import type { PillarId } from '../../philV3/agent/pillarRouter.ts';
import type { SurfaceWrite } from '../../platform/surfaceTypes.ts';
import type { PhilToolDecl } from './types.ts';
import { GRANTS_TOOLS } from './grants.ts';
import { FINANCE_LEDGER_TOOLS } from './financeLedger.ts';
import { FINANCE_BILLS_TOOLS } from './financeBills.ts';
import { DONOR_TOOLS } from './donors.ts';
import { PROGRAM_TOOLS } from './programs.ts';
import { CAMPAIGN_TOOLS } from './campaigns.ts';
import { EVENT_VOLUNTEER_TOOLS } from './eventsVolunteers.ts';
import { ORG_PEOPLE_TOOLS } from './orgPeople.ts';
import { PLATFORM_TOOLS } from './platform.ts';

export type { PhilToolChange, PhilToolDecl, ProjectedCardKind } from './types.ts';

export const PHIL_TOOL_DECLS: readonly PhilToolDecl[] = Object.freeze([
  ...GRANTS_TOOLS,
  ...FINANCE_LEDGER_TOOLS,
  ...FINANCE_BILLS_TOOLS,
  ...DONOR_TOOLS,
  ...PROGRAM_TOOLS,
  ...CAMPAIGN_TOOLS,
  ...EVENT_VOLUNTEER_TOOLS,
  ...ORG_PEOPLE_TOOLS,
  ...PLATFORM_TOOLS,
]);

const BY_NAME: ReadonlyMap<string, PhilToolDecl> = new Map(
  PHIL_TOOL_DECLS.map((decl) => [decl.name, decl]),
);

/** The declaration for a tool name, or undefined. */
export function getToolDecl(name: string): PhilToolDecl | undefined {
  return BY_NAME.get(name);
}

/** Tool names a pillar offers as writes, in declaration order. */
export function declaredPillarWrites(pillar: PillarId): string[] {
  return PHIL_TOOL_DECLS.filter((decl) => decl.pillars?.includes(pillar)).map((d) => d.name);
}

/** The governed writes declarations add to one surface, in declaration order. */
export function declaredSurfaceWrites(surfaceId: string): SurfaceWrite[] {
  const out: SurfaceWrite[] = [];
  for (const decl of PHIL_TOOL_DECLS) {
    if (decl.surface?.surfaceId !== surfaceId) continue;
    const { surfaceId: _id, ...write } = decl.surface;
    out.push({ action: decl.name, ...write });
  }
  return out;
}

/** Tools an area declares as offered to the production loop. */
export const DECLARED_OFFERED_TOOL_NAMES: readonly string[] = PHIL_TOOL_DECLS.filter(
  (decl) => decl.offered === true,
).map((decl) => decl.name);

/** Edit capabilities an area declares, for the write catalog. */
export const DECLARED_TOOL_CAPABILITIES: readonly Capability[] = PHIL_TOOL_DECLS.flatMap((decl) =>
  decl.capability ? [decl.capability] : [],
);
