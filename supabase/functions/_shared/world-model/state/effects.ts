/**
 * Effect types — declarative descriptions of state mutations.
 *
 * Phase 4 primitive: an Effect describes a single atomic change to a
 * WorldModelSnapshot. Effects are the "instructions" the transition
 * function interprets. They are data, not code — this enables:
 *   - Serialization (effects can be stored, replayed, or sent to frontend)
 *   - Composition (multiple effects form one logical action)
 *   - Preview (show the user what will change before committing)
 *
 * Design: effects target specific collections and entities by ID.
 * They do NOT perform the actual DB write — they only modify the
 * in-memory snapshot. The real write happens only if the user approves
 * the proposed action.
 */

import type { EntityId, ISODateTime } from '../domain/types.ts';

/**
 * The collection names that hold entity arrays in WorldModelSnapshot.
 * These are the targets for collection-level effects.
 */
export type CollectionName =
  | 'programs'
  | 'grants'
  | 'grantApplications'
  | 'opportunities'
  | 'funders'
  | 'campaigns'
  | 'events'
  | 'donations'
  | 'team';

/**
 * Scalar fields in WorldModelSnapshot that can be updated directly.
 */
export type ScalarFieldName = 'organization' | 'organizationFlags' | 'orgRollup';

/**
 * Add a new entity to a collection.
 */
export type AddEntityEffect = {
  kind: 'add_entity';
  collection: CollectionName;
  entity: Record<string, unknown> & { id: EntityId };
};

/**
 * Remove an entity from a collection by ID.
 */
export type RemoveEntityEffect = {
  kind: 'remove_entity';
  collection: CollectionName;
  entityId: EntityId;
};

/**
 * Update specific fields on an existing entity in a collection.
 * Only the fields in `changes` are overwritten; others remain unchanged.
 */
export type UpdateEntityEffect = {
  kind: 'update_entity';
  collection: CollectionName;
  entityId: EntityId;
  changes: Record<string, unknown>;
};

/**
 * Replace a scalar field on the snapshot (organization, orgRollup, etc.).
 * Pass `value: null` to clear.
 */
export type UpdateScalarEffect = {
  kind: 'update_scalar';
  field: ScalarFieldName;
  value: Record<string, unknown> | null;
};

/**
 * Union of all effect types.
 */
export type Effect = AddEntityEffect | RemoveEntityEffect | UpdateEntityEffect | UpdateScalarEffect;

/**
 * An action descriptor — a named set of effects that represents one
 * logical user action (e.g., "hire a staff member" = add to team +
 * update org rollup).
 *
 * This is what proposeAction would generate for Phase 4 simulation.
 */
export type ActionDescriptor = {
  /** Human-readable action name (e.g., "Add program", "Submit grant"). */
  name: string;

  /** Optional description of why this action is being performed. */
  description?: string;

  /** The effects this action produces on the snapshot. */
  effects: Effect[];

  /** When this action was constructed. */
  createdAt: ISODateTime;

  /** Which capability (if any) generated this action. */
  sourceCapability?: string;
};
