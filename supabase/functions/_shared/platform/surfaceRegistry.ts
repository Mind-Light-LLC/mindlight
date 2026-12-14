/**
 * The platform surface registry (Edge / Deno runtime).
 *
 * Assembles the per-area records into one ordered list and exposes the lookups
 * every consumer needs. This is Track A's single source: the workspace atlas,
 * the navigate catalog, the capability-by-mode map and the feature-access write
 * table all become projections of it (see `surfaceProjections.ts`).
 *
 * INERT BY DESIGN in this increment. Nothing in the turn path reads this module
 * yet. It ships alongside tests that prove it agrees with all four shipping
 * registries, so the rewire that follows is a provable no-op rather than a
 * hopeful one.
 *
 * TWO INVARIANTS, both test-enforced, both load-bearing:
 *   1. Surface ids are unique. Otherwise `getSurface` is order-dependent.
 *   2. Action ids are unique ACROSS the whole registry. `surfaceWriteLevel` is
 *      a flat scan, exactly like the shipping `actionWriteLevel`, so the same
 *      action listed twice at two levels would resolve by declaration order.
 *      That is how a `confirm` action quietly becomes `auto`.
 *
 * Pure data plus pure lookups. No I/O. No `any`.
 */

import type {
  PlatformSurface,
  SurfaceExecutor,
  SurfaceWrite,
  SurfaceWriteLevel,
} from './surfaceTypes.ts';
import { splitSurfaceId } from './surfaceTypes.ts';
import { GRANTS_SURFACES } from './surfaces/grants.ts';
import { FINANCE_SURFACES } from './surfaces/finance.ts';
import { DONOR_SURFACES, TEAM_SURFACES } from './surfaces/people.ts';
import { PROGRAM_SURFACES, CAMPAIGN_SURFACES } from './surfaces/programs.ts';
import { MAP_SURFACES } from './surfaces/map.ts';
import { SETTINGS_SURFACES } from './surfaces/settings.ts';
import { CORE_SURFACES } from './surfaces/core.ts';
import { declaredSurfaceWrites } from '../lam/tools/mod.ts';

/** Every shipping surface of the signed-in workspace, in presentation order. */
/**
 * Append the governed writes that tool declarations place on a surface
 * (`surface` in `lam/tools/<area>.ts`), so an area cell adds a write without
 * editing a shared surface file.
 */
function withDeclaredWrites(entry: PlatformSurface): PlatformSurface {
  const declared = declaredSurfaceWrites(entry.id);
  return declared.length === 0 ? entry : { ...entry, writes: [...entry.writes, ...declared] };
}

export const PLATFORM_SURFACES: readonly PlatformSurface[] = Object.freeze(
  [
    ...CORE_SURFACES,
    ...GRANTS_SURFACES,
    ...DONOR_SURFACES,
    ...MAP_SURFACES,
    ...PROGRAM_SURFACES,
    ...FINANCE_SURFACES,
    ...CAMPAIGN_SURFACES,
    ...TEAM_SURFACES,
    ...SETTINGS_SURFACES,
  ].map(withDeclaredWrites),
);

const BY_ID: ReadonlyMap<string, PlatformSurface> = new Map(
  PLATFORM_SURFACES.map((entry) => [entry.id, entry]),
);

/** Resolve one surface by its `<tab>` or `<tab>:<subTab>` address. Null when unknown. */
export function getSurface(id: string): PlatformSurface | null {
  if (typeof id !== 'string') return null;
  const { tab, subTab } = splitSurfaceId(id);
  const normalized = subTab ? `${tab}:${subTab}` : tab;
  return BY_ID.get(normalized) ?? null;
}

/** True when the id names a real surface. */
export function isKnownSurface(id: string): boolean {
  return getSurface(id) !== null;
}

/** Top-level surfaces only (no sub-tab segment). */
export function listTopLevelSurfaces(): readonly PlatformSurface[] {
  return PLATFORM_SURFACES.filter((entry) => entry.subTab === null);
}

/** The sub-surfaces of one tab, in declaration order. */
export function listChildSurfaces(tab: string): readonly PlatformSurface[] {
  const root = splitSurfaceId(tab).tab;
  return PLATFORM_SURFACES.filter((entry) => entry.tab === root && entry.subTab !== null);
}

/**
 * Surfaces the user can actually reach. Every user-facing projection filters on
 * this, so a config-hidden tab can never be described or offered as a target.
 */
export function listVisibleSurfaces(): readonly PlatformSurface[] {
  return PLATFORM_SURFACES.filter((entry) => entry.visible);
}

/** Visible AND accepted by the navigate catalog. */
export function listNavigableSurfaces(): readonly PlatformSurface[] {
  return PLATFORM_SURFACES.filter((entry) => entry.visible && entry.navigable);
}

/** Every declared write, paired with the surface it belongs to. */
export function listWrites(): ReadonlyArray<{ surface: PlatformSurface; write: SurfaceWrite }> {
  const out: Array<{ surface: PlatformSurface; write: SurfaceWrite }> = [];
  for (const entry of PLATFORM_SURFACES) {
    for (const write of entry.writes) out.push({ surface: entry, write });
  }
  return out;
}

/**
 * Flat lookup of the granted write level for an action across all surfaces.
 * Fails closed: an action no surface grants resolves to 'none'. Mirrors the
 * shipping `actionWriteLevel` contract exactly.
 */
export function surfaceWriteLevel(action: string): SurfaceWriteLevel {
  for (const entry of PLATFORM_SURFACES) {
    const write = entry.writes.find((candidate) => candidate.action === action);
    if (write) return write.level;
  }
  return 'none';
}

/**
 * The honest sentence Phil says instead of attempting an action it may not
 * take. Null when the action is permitted, or when it is unknown (an unknown
 * action gets a generic refusal from the caller, never an invented reason).
 */
export function surfaceWriteReason(action: string): string | null {
  for (const entry of PLATFORM_SURFACES) {
    const write = entry.writes.find((candidate) => candidate.action === action);
    if (write) return write.level === 'none' ? (write.reason ?? null) : null;
  }
  return null;
}

/** The surface an action belongs to, for provenance and navigation hand-offs. */
export function findSurfaceForAction(action: string): PlatformSurface | null {
  for (const entry of PLATFORM_SURFACES) {
    if (entry.writes.some((candidate) => candidate.action === action)) return entry;
  }
  return null;
}

/**
 * How an action runs once approved, or null when nothing grants it.
 *
 * The client's "Approve and Run" resolves an `assistantActions` HANDLER name;
 * a staged action's target is whatever names the capability. Consulting this
 * before writing a work item is what stops the two namespaces from silently
 * disagreeing and leaving approval with a dead button.
 */
export function resolveSurfaceExecutor(action: string): SurfaceExecutor | null {
  for (const entry of PLATFORM_SURFACES) {
    const write = entry.writes.find((candidate) => candidate.action === action);
    if (write) return write.executor ?? null;
  }
  return null;
}

/** Every action whose executor is a client `assistantActions` handler name. */
export function listAssistantActionWrites(): readonly string[] {
  return listWrites()
    .filter(({ write }) => write.executor === 'assistant_action')
    .map(({ write }) => write.action);
}

/**
 * Governed writes that do not say how they would run. Empty in a healthy
 * registry: a new write cannot be added without declaring an executor, because
 * an action nobody can execute is a button that fails after a human approves it.
 */
export function findWritesMissingExecutor(): readonly string[] {
  return listWrites()
    .filter(({ write }) => write.level !== 'none' && !write.executor)
    .map(({ write }) => write.action);
}

/** Duplicate surface ids. Empty in a healthy registry; asserted by test. */
export function findDuplicateSurfaceIds(): readonly string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const entry of PLATFORM_SURFACES) {
    if (seen.has(entry.id)) duplicates.add(entry.id);
    seen.add(entry.id);
  }
  return [...duplicates];
}

/** Duplicate action ids across surfaces. Empty in a healthy registry. */
export function findDuplicateActions(): readonly string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const { write } of listWrites()) {
    if (seen.has(write.action)) duplicates.add(write.action);
    seen.add(write.action);
  }
  return [...duplicates];
}

/**
 * Entries that break the reason contract: a 'none' write with no honest
 * sentence behind it, which would leave Phil refusing without explaining.
 */
export function findRefusalsMissingReason(): readonly string[] {
  return listWrites()
    .filter(({ write }) => write.level === 'none' && !write.reason)
    .map(({ write }) => write.action);
}
