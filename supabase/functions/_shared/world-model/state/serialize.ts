/**
 * Snapshot serialization — JSON-safe representation of WorldModelSnapshot.
 *
 * WorldModelSnapshot contains Set and Map which aren't JSON-native.
 * These functions convert to/from a plain JSON-safe shape for:
 *   - Persistence (storing hypotheticals for later review)
 *   - Transport (sending snapshots to frontend/MCP)
 *   - Logging (structured audit of what-if scenarios)
 */

import type { WorldModelSnapshot, EntityClass } from '../domain/snapshot.ts';
import type { EntityId } from '../domain/types.ts';
import type { ProgramFinancialRollup } from '../domain/program.ts';

/**
 * JSON-safe representation of a WorldModelSnapshot.
 * All Sets become arrays, Maps become arrays of [key, value] tuples.
 */
export type SerializedSnapshot = Omit<WorldModelSnapshot, 'loaded' | 'programRollups'> & {
  loaded: EntityClass[];
  programRollups: Array<[EntityId, ProgramFinancialRollup]>;
};

/**
 * Serialize a snapshot to a JSON-safe plain object.
 */
export function serializeSnapshot(snapshot: WorldModelSnapshot): SerializedSnapshot {
  return {
    generatedAt: snapshot.generatedAt,
    nonprofitId: snapshot.nonprofitId,
    loaded: [...snapshot.loaded],
    organization: snapshot.organization,
    organizationFlags: snapshot.organizationFlags,
    programs: snapshot.programs,
    programRollups: [...snapshot.programRollups.entries()],
    grants: snapshot.grants,
    grantApplications: snapshot.grantApplications,
    opportunities: snapshot.opportunities,
    funders: snapshot.funders,
    campaigns: snapshot.campaigns,
    events: snapshot.events,
    donations: snapshot.donations,
    team: snapshot.team,
    financialTransactions: snapshot.financialTransactions,
    assertions: snapshot.assertions,
    orgRollup: snapshot.orgRollup,
    crossPillarRollup: snapshot.crossPillarRollup,
  };
}

/**
 * Deserialize a plain object back into a WorldModelSnapshot.
 */
export function deserializeSnapshot(data: SerializedSnapshot): WorldModelSnapshot {
  return {
    generatedAt: data.generatedAt,
    nonprofitId: data.nonprofitId,
    loaded: new Set(data.loaded),
    organization: data.organization,
    organizationFlags: data.organizationFlags,
    programs: data.programs,
    programRollups: new Map(data.programRollups),
    grants: data.grants,
    grantApplications: data.grantApplications,
    opportunities: data.opportunities,
    funders: data.funders,
    campaigns: data.campaigns,
    events: data.events,
    donations: data.donations,
    team: data.team,
    financialTransactions: data.financialTransactions,
    assertions: data.assertions ?? [],
    orgRollup: data.orgRollup,
    crossPillarRollup: data.crossPillarRollup,
  };
}

/**
 * Round-trip a snapshot through JSON (serialize → JSON.stringify → parse → deserialize).
 * Useful for verifying serialization fidelity.
 */
export function roundTripSnapshot(snapshot: WorldModelSnapshot): WorldModelSnapshot {
  const json = JSON.stringify(serializeSnapshot(snapshot));
  return deserializeSnapshot(JSON.parse(json) as SerializedSnapshot);
}
