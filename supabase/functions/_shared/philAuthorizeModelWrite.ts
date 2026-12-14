/**
 * The model-commit authorizer (Edge / Deno runtime).
 *
 * C1.1 of the v4 plan: every write the MODEL wants to commit must pass
 * `decidePhilWrite` with `actor: 'model'` and the workspace autonomy read from
 * `nonprofits.team_settings`. The client cannot choose the actor or the level.
 * Both are forced here so a spoofed body cannot widen the grant.
 *
 * This module DECIDES. It does not execute. A denial means the caller must
 * draft. Group B/C writes (`event-create` and siblings) then commit in the
 * matching phil-v3 executor; other writes still land through the client
 * handler after this gate.
 *
 * Reuses `loadWorkspaceAutonomy` and `authorizePhilWrite`. No new table.
 * No `any`. No em dashes.
 */

import { authorizePhilWrite, type GateClient, type PhilWriteDecision } from './philWriteGate.ts';
import { loadWorkspaceAutonomy, type AutonomyReadClient } from './philAutonomyStore.ts';
import type { PhilAutonomyLevel } from './philAutonomyPolicy.ts';

/** Client slice both readers need. A real SupabaseClient is assignable. */
export type ModelWriteClient = GateClient & AutonomyReadClient;

export interface AuthorizeModelWriteInput {
  action: string;
  nonprofitId: string;
  userId: string;
  client: ModelWriteClient;
}

export type ModelWriteDecision = PhilWriteDecision & {
  /** The level the gate actually consulted, always from the workspace row. */
  autonomy: PhilAutonomyLevel;
};

/**
 * Load the workspace leash, then decide as the MODEL. Never reads actor or
 * autonomy from the caller. Fail-safe: a missing settings bag is `ask`.
 */
export async function authorizeModelWrite(
  input: AuthorizeModelWriteInput,
): Promise<ModelWriteDecision> {
  const autonomy = await loadWorkspaceAutonomy(input.client, input.nonprofitId);
  const decision = await authorizePhilWrite({
    action: input.action,
    nonprofitId: input.nonprofitId,
    userId: input.userId,
    actor: 'model',
    autonomy,
    client: input.client,
  });
  return { ...decision, autonomy };
}
