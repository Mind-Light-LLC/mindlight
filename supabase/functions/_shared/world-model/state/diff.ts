/**
 * Snapshot diff — compute what changed between two WorldModelSnapshots.
 *
 * Phase 3 primitive: given a before and after snapshot, produce a structured
 * diff describing added, removed, and modified entities per collection.
 * This enables Phil to explain "what would change" when presenting a
 * hypothetical scenario to the user.
 *
 * Strategy:
 *   - Entity collections are diffed by `id` (set intersection/difference).
 *   - Scalar fields (organization, orgRollup) are compared by shallow equality.
 *   - Modified entities report which top-level fields changed.
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import type { EntityId } from '../domain/types.ts';

/** A single entity that was added, removed, or modified. */
export type EntityChange<T = Record<string, unknown>> = {
  id: EntityId;
  entity: T;
};

/** Fields that changed on a modified entity. */
export type EntityModification = {
  id: EntityId;
  changedFields: string[];
};

/** Diff for a single entity collection (array of entities with `id`). */
export type CollectionDiff = {
  added: EntityChange[];
  removed: EntityChange[];
  modified: EntityModification[];
};

/** Diff for a scalar field (organization, orgRollup). */
export type ScalarDiff = {
  changed: boolean;
  changedFields: string[];
};

/** Full diff between two snapshots. */
export type SnapshotDiff = {
  organization: ScalarDiff;
  orgRollup: ScalarDiff;
  programs: CollectionDiff;
  grants: CollectionDiff;
  grantApplications: CollectionDiff;
  opportunities: CollectionDiff;
  funders: CollectionDiff;
  campaigns: CollectionDiff;
  events: CollectionDiff;
  donations: CollectionDiff;
  team: CollectionDiff;
};

/**
 * Compute the diff between two snapshots.
 *
 * Compares entity collections by ID, scalars by field equality.
 * Only loaded entity classes are compared — if a class wasn't loaded
 * in either snapshot, its diff is empty (no false positives).
 */
export function diffSnapshots(before: WorldModelSnapshot, after: WorldModelSnapshot): SnapshotDiff {
  return {
    organization: diffScalar(before.organization, after.organization),
    orgRollup: diffScalar(before.orgRollup, after.orgRollup),
    programs: diffCollection(before.programs, after.programs),
    grants: diffCollection(before.grants, after.grants),
    grantApplications: diffCollection(before.grantApplications, after.grantApplications),
    opportunities: diffCollection(before.opportunities, after.opportunities),
    funders: diffCollection(before.funders, after.funders),
    campaigns: diffCollection(before.campaigns, after.campaigns),
    events: diffCollection(before.events, after.events),
    donations: diffCollection(before.donations, after.donations),
    team: diffCollection(before.team, after.team),
  };
}

/**
 * Check if a diff has any changes at all.
 */
export function isDiffEmpty(diff: SnapshotDiff): boolean {
  if (diff.organization.changed || diff.orgRollup.changed) return false;
  const collections: CollectionDiff[] = [
    diff.programs,
    diff.grants,
    diff.grantApplications,
    diff.opportunities,
    diff.funders,
    diff.campaigns,
    diff.events,
    diff.donations,
    diff.team,
  ];
  return collections.every(
    (c) => c.added.length === 0 && c.removed.length === 0 && c.modified.length === 0,
  );
}

/**
 * Summarize a diff as a human-readable string (for Phil's explanations).
 */
export function summarizeDiff(diff: SnapshotDiff): string {
  const parts: string[] = [];
  if (diff.organization.changed) {
    parts.push(`org profile: ${diff.organization.changedFields.join(', ')} changed`);
  }
  if (diff.orgRollup.changed) {
    parts.push(`org rollup: ${diff.orgRollup.changedFields.join(', ')} changed`);
  }
  const collections = [
    ['programs', diff.programs],
    ['grants', diff.grants],
    ['grant applications', diff.grantApplications],
    ['opportunities', diff.opportunities],
    ['funders', diff.funders],
    ['campaigns', diff.campaigns],
    ['events', diff.events],
    ['donations', diff.donations],
    ['team members', diff.team],
  ] as const;
  for (const [name, col] of collections) {
    const segments: string[] = [];
    if (col.added.length > 0) segments.push(`+${col.added.length}`);
    if (col.removed.length > 0) segments.push(`-${col.removed.length}`);
    if (col.modified.length > 0) segments.push(`~${col.modified.length}`);
    if (segments.length > 0) parts.push(`${name}: ${segments.join(', ')}`);
  }
  return parts.length > 0 ? parts.join('; ') : 'no changes';
}

// ─── Internal helpers ────────────────────────────────────────────────────

type EntityLike = { id: EntityId; [key: string]: unknown };

function diffCollection(before: EntityLike[], after: EntityLike[]): CollectionDiff {
  const beforeMap = new Map(before.map((e) => [e.id, e]));
  const afterMap = new Map(after.map((e) => [e.id, e]));

  const added: EntityChange[] = [];
  const removed: EntityChange[] = [];
  const modified: EntityModification[] = [];

  for (const [id, entity] of afterMap) {
    if (!beforeMap.has(id)) {
      added.push({ id, entity: entity as Record<string, unknown> });
    }
  }

  for (const [id, entity] of beforeMap) {
    if (!afterMap.has(id)) {
      removed.push({ id, entity: entity as Record<string, unknown> });
    }
  }

  for (const [id, beforeEntity] of beforeMap) {
    const afterEntity = afterMap.get(id);
    if (!afterEntity) continue;
    const changedFields = getChangedFields(beforeEntity, afterEntity);
    if (changedFields.length > 0) {
      modified.push({ id, changedFields });
    }
  }

  return { added, removed, modified };
}

function diffScalar(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): ScalarDiff {
  if (before === null && after === null) return { changed: false, changedFields: [] };
  if (before === null || after === null) {
    return { changed: true, changedFields: ['(entire object)'] };
  }
  const changedFields = getChangedFields(before, after);
  return { changed: changedFields.length > 0, changedFields };
}

function getChangedFields(a: Record<string, unknown>, b: Record<string, unknown>): string[] {
  const allKeys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const changed: string[] = [];
  for (const key of allKeys) {
    if (!shallowEqual(a[key], b[key])) {
      changed.push(key);
    }
  }
  return changed;
}

function shallowEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a === b;
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((val, i) => shallowEqual(val, b[i]));
  }
  if (typeof a === 'object' && typeof b === 'object') {
    const aObj = a as Record<string, unknown>;
    const bObj = b as Record<string, unknown>;
    const keys = new Set([...Object.keys(aObj), ...Object.keys(bObj)]);
    for (const key of keys) {
      if (!shallowEqual(aObj[key], bObj[key])) return false;
    }
    return true;
  }
  return false;
}
