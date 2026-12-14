/**
 * Transition function — apply effects to a WorldModelSnapshot.
 *
 * Phase 4 primitive: the deterministic transition function P(s, a) → s'.
 * Given a snapshot (s) and a set of effects (a), produces a new snapshot (s').
 *
 * For the deterministic core of the nonprofit domain (bookkeeping, org changes,
 * team updates), this is exact — there is one and only one outcome for each
 * effect. No learning required.
 *
 * Design:
 *   - `applyEffect(snapshot, effect)` mutates a snapshot in place (caller forks first)
 *   - `applyEffects(snapshot, effects)` applies a sequence of effects
 *   - `simulateAction(snapshot, action)` = fork + apply + diff (the full what-if)
 *
 * All functions assume the snapshot has already been forked. They mutate the
 * passed snapshot directly for efficiency. Use `forkSnapshot()` first if you
 * need to preserve the original.
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';

import type {
  Effect,
  ActionDescriptor,
  CollectionName,
  AddEntityEffect,
  RemoveEntityEffect,
  UpdateEntityEffect,
  UpdateScalarEffect,
} from './effects.ts';
import type { SnapshotDiff } from './diff.ts';
import { forkSnapshot } from './fork.ts';
import { diffSnapshots } from './diff.ts';

/**
 * Result of a simulation — the new state plus the diff showing what changed.
 */
export type SimulationResult = {
  /** The snapshot after all effects have been applied. */
  snapshot: WorldModelSnapshot;

  /** The diff between the original and the result. */
  diff: SnapshotDiff;

  /** The action that was simulated. */
  action: ActionDescriptor;

  /** Whether all effects applied successfully. */
  ok: boolean;

  /** Errors encountered during application (non-fatal — partial apply). */
  errors: EffectError[];
};

/**
 * An error from applying a single effect.
 */
export type EffectError = {
  effectIndex: number;
  effect: Effect;
  message: string;
};

/**
 * Apply a single effect to a snapshot (mutates in place).
 *
 * Returns null on success, or an error message on failure.
 * Failures are non-fatal — the snapshot remains in a consistent state,
 * the effect is simply skipped.
 */
export function applyEffect(snapshot: WorldModelSnapshot, effect: Effect): string | null {
  switch (effect.kind) {
    case 'add_entity':
      return applyAddEntity(snapshot, effect);
    case 'remove_entity':
      return applyRemoveEntity(snapshot, effect);
    case 'update_entity':
      return applyUpdateEntity(snapshot, effect);
    case 'update_scalar':
      return applyUpdateScalar(snapshot, effect);
    default:
      return `Unknown effect kind: ${(effect as { kind: string }).kind}`;
  }
}

/**
 * Apply a sequence of effects to a snapshot (mutates in place).
 *
 * Returns an array of errors (empty if all succeeded).
 * Partial application: if one effect fails, subsequent effects still apply.
 */
export function applyEffects(snapshot: WorldModelSnapshot, effects: Effect[]): EffectError[] {
  const errors: EffectError[] = [];
  for (let i = 0; i < effects.length; i++) {
    const msg = applyEffect(snapshot, effects[i]);
    if (msg !== null) {
      errors.push({ effectIndex: i, effect: effects[i], message: msg });
    }
  }
  return errors;
}

/**
 * Simulate an action: fork the snapshot, apply all effects, compute the diff.
 *
 * This is the full what-if primitive:
 *   1. Deep-copy the original snapshot (fork)
 *   2. Apply all effects from the action descriptor
 *   3. Compute the diff between original and result
 *   4. Return { snapshot, diff, ok, errors }
 *
 * The original snapshot is never modified.
 */
export function simulateAction(
  original: WorldModelSnapshot,
  action: ActionDescriptor,
): SimulationResult {
  const forked = forkSnapshot(original);
  const errors = applyEffects(forked, action.effects);
  const diff = diffSnapshots(original, forked);

  return {
    snapshot: forked,
    diff,
    action,
    ok: errors.length === 0,
    errors,
  };
}

// ─── Internal effect applicators ─────────────────────────────────────────

function getCollection(
  snapshot: WorldModelSnapshot,
  name: CollectionName,
): Array<Record<string, unknown>> | null {
  switch (name) {
    case 'programs':
      return snapshot.programs as unknown as Array<Record<string, unknown>>;
    case 'grants':
      return snapshot.grants as unknown as Array<Record<string, unknown>>;
    case 'grantApplications':
      return snapshot.grantApplications as unknown as Array<Record<string, unknown>>;
    case 'opportunities':
      return snapshot.opportunities as unknown as Array<Record<string, unknown>>;
    case 'funders':
      return snapshot.funders as unknown as Array<Record<string, unknown>>;
    case 'campaigns':
      return snapshot.campaigns as unknown as Array<Record<string, unknown>>;
    case 'events':
      return snapshot.events as unknown as Array<Record<string, unknown>>;
    case 'donations':
      return snapshot.donations as unknown as Array<Record<string, unknown>>;
    case 'team':
      return snapshot.team as unknown as Array<Record<string, unknown>>;
    default:
      return null;
  }
}

function applyAddEntity(snapshot: WorldModelSnapshot, effect: AddEntityEffect): string | null {
  const collection = getCollection(snapshot, effect.collection);
  if (collection === null) {
    return `Unknown collection: ${effect.collection}`;
  }

  // Check for duplicate ID
  const existing = collection.find((e) => (e as { id: string }).id === effect.entity.id);
  if (existing) {
    return `Entity with id ${effect.entity.id} already exists in ${effect.collection}`;
  }

  collection.push(effect.entity);
  return null;
}

function applyRemoveEntity(
  snapshot: WorldModelSnapshot,
  effect: RemoveEntityEffect,
): string | null {
  const collection = getCollection(snapshot, effect.collection);
  if (collection === null) {
    return `Unknown collection: ${effect.collection}`;
  }

  const index = collection.findIndex((e) => (e as { id: string }).id === effect.entityId);
  if (index === -1) {
    return `Entity with id ${effect.entityId} not found in ${effect.collection}`;
  }

  collection.splice(index, 1);
  return null;
}

function applyUpdateEntity(
  snapshot: WorldModelSnapshot,
  effect: UpdateEntityEffect,
): string | null {
  const collection = getCollection(snapshot, effect.collection);
  if (collection === null) {
    return `Unknown collection: ${effect.collection}`;
  }

  const entity = collection.find((e) => (e as { id: string }).id === effect.entityId);
  if (!entity) {
    return `Entity with id ${effect.entityId} not found in ${effect.collection}`;
  }

  // Merge changes into the entity
  for (const [key, value] of Object.entries(effect.changes)) {
    (entity as Record<string, unknown>)[key] = value;
  }

  return null;
}

function applyUpdateScalar(
  snapshot: WorldModelSnapshot,
  effect: UpdateScalarEffect,
): string | null {
  switch (effect.field) {
    case 'organization':
      if (effect.value === null) {
        snapshot.organization = null;
      } else if (snapshot.organization === null) {
        // deno-lint-ignore no-explicit-any
        snapshot.organization = effect.value as any;
      } else {
        for (const [key, value] of Object.entries(effect.value)) {
          (snapshot.organization as Record<string, unknown>)[key] = value;
        }
      }
      return null;

    case 'organizationFlags':
      if (effect.value === null) {
        snapshot.organizationFlags = null;
      } else if (snapshot.organizationFlags === null) {
        // deno-lint-ignore no-explicit-any
        snapshot.organizationFlags = effect.value as any;
      } else {
        for (const [key, value] of Object.entries(effect.value)) {
          (snapshot.organizationFlags as Record<string, unknown>)[key] = value;
        }
      }
      return null;

    case 'orgRollup':
      if (effect.value === null) {
        snapshot.orgRollup = null;
      } else if (snapshot.orgRollup === null) {
        // deno-lint-ignore no-explicit-any
        snapshot.orgRollup = effect.value as any;
      } else {
        for (const [key, value] of Object.entries(effect.value)) {
          (snapshot.orgRollup as Record<string, unknown>)[key] = value;
        }
      }
      return null;

    default:
      return `Unknown scalar field: ${effect.field}`;
  }
}
