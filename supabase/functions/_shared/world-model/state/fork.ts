/**
 * Snapshot fork — deep-copy a WorldModelSnapshot into an independent value.
 *
 * Phase 3 primitive: the fork creates a mutable copy of a snapshot that
 * code can freely modify without affecting the original (or the live DB).
 * This is the precondition for Phase 4's "apply effect to a hypothetical."
 *
 * Deep-cloning strategy:
 *   - Set<EntityClass> → new Set(original)
 *   - Map<EntityId, T> → new Map(original) with each value structuredClone'd
 *   - Entity arrays → structuredClone (plain objects, no class instances)
 *   - Scalars/nulls → direct copy
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import type { EntityId } from '../domain/types.ts';
import type { ProgramFinancialRollup } from '../domain/program.ts';

/**
 * Deep-copy a snapshot into an independent mutable value.
 *
 * The result shares no references with the original — any mutation to
 * the fork leaves the source unchanged. This is the branching primitive
 * for what-if planning.
 */
export function forkSnapshot(source: WorldModelSnapshot): WorldModelSnapshot {
  return {
    generatedAt: source.generatedAt,
    nonprofitId: source.nonprofitId,
    loaded: new Set(source.loaded),
    organization: source.organization ? structuredClone(source.organization) : null,
    organizationFlags: source.organizationFlags ? structuredClone(source.organizationFlags) : null,
    programs: structuredClone(source.programs),
    programRollups: cloneRollupMap(source.programRollups),
    grants: structuredClone(source.grants),
    grantApplications: structuredClone(source.grantApplications),
    opportunities: structuredClone(source.opportunities),
    funders: structuredClone(source.funders),
    campaigns: structuredClone(source.campaigns),
    events: structuredClone(source.events),
    donations: structuredClone(source.donations),
    team: structuredClone(source.team),
    financialTransactions: structuredClone(source.financialTransactions),
    assertions: structuredClone(source.assertions),
    orgRollup: source.orgRollup ? structuredClone(source.orgRollup) : null,
    crossPillarRollup: source.crossPillarRollup ? structuredClone(source.crossPillarRollup) : null,
  };
}

function cloneRollupMap(
  source: Map<EntityId, ProgramFinancialRollup>,
): Map<EntityId, ProgramFinancialRollup> {
  const clone = new Map<EntityId, ProgramFinancialRollup>();
  for (const [key, value] of source) {
    clone.set(key, structuredClone(value));
  }
  return clone;
}
