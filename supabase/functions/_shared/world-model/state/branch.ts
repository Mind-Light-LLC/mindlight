/**
 * Snapshot branching — track lineage of forked snapshots.
 *
 * Phase 3 primitive: a SnapshotBranch wraps a WorldModelSnapshot with
 * metadata about where it came from (parent), when it was forked, and
 * what it represents (label). This enables scenario comparison and
 * undo/rollback reasoning.
 *
 * Design:
 *   - Branches are identified by auto-generated IDs.
 *   - A branch with parentId=null is a "root" (loaded from DB).
 *   - Forking a branch creates a child branch with its own snapshot copy.
 *   - Labels are human-readable scenario names (e.g. "If Ford grant fails").
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import type { EntityId, ISODateTime } from '../domain/types.ts';
import { forkSnapshot } from './fork.ts';

/** Unique identifier for a branch. */
export type BranchId = string;

/**
 * A branch: a snapshot with lineage metadata.
 */
export type SnapshotBranch = {
  /** Unique ID for this branch. */
  id: BranchId;

  /** Human-readable label describing this scenario. */
  label: string;

  /** The parent branch this was forked from (null = root/live). */
  parentId: BranchId | null;

  /** The nonprofit this branch belongs to. */
  nonprofitId: EntityId;

  /** When this branch was created. */
  createdAt: ISODateTime;

  /** The snapshot state in this branch. Mutable after fork. */
  snapshot: WorldModelSnapshot;
};

let branchCounter = 0;

function generateBranchId(): BranchId {
  branchCounter += 1;
  return `branch_${Date.now()}_${branchCounter}`;
}

/**
 * Create a root branch from a snapshot (no parent — represents live state).
 */
export function createRootBranch(snapshot: WorldModelSnapshot, label = 'current'): SnapshotBranch {
  return {
    id: generateBranchId(),
    label,
    parentId: null,
    nonprofitId: snapshot.nonprofitId,
    createdAt: new Date().toISOString(),
    snapshot,
  };
}

/**
 * Fork a branch: create a child branch with an independent snapshot copy.
 *
 * The child's snapshot is a deep clone of the parent's — subsequent
 * mutations to either branch don't affect the other.
 */
export function forkBranch(parent: SnapshotBranch, label: string): SnapshotBranch {
  return {
    id: generateBranchId(),
    label,
    parentId: parent.id,
    nonprofitId: parent.nonprofitId,
    createdAt: new Date().toISOString(),
    snapshot: forkSnapshot(parent.snapshot),
  };
}

/**
 * A workspace holding multiple branches for scenario comparison.
 *
 * Use this when Phil needs to evaluate multiple what-if scenarios
 * against the same nonprofit's state.
 */
export type BranchWorkspace = {
  /** The nonprofit all branches relate to. */
  nonprofitId: EntityId;

  /** All branches in this workspace, keyed by ID. */
  branches: Map<BranchId, SnapshotBranch>;

  /** The root branch (live state). */
  rootId: BranchId;
};

/**
 * Create a workspace from a root snapshot.
 * The root branch represents the current live state.
 */
export function createWorkspace(snapshot: WorldModelSnapshot): BranchWorkspace {
  const root = createRootBranch(snapshot);
  return {
    nonprofitId: snapshot.nonprofitId,
    branches: new Map([[root.id, root]]),
    rootId: root.id,
  };
}

/**
 * Fork a branch within a workspace, adding the new branch to the workspace.
 */
export function forkInWorkspace(
  workspace: BranchWorkspace,
  parentId: BranchId,
  label: string,
): SnapshotBranch {
  const parent = workspace.branches.get(parentId);
  if (!parent) {
    throw new Error(`Branch not found: ${parentId}`);
  }
  const child = forkBranch(parent, label);
  workspace.branches.set(child.id, child);
  return child;
}

/**
 * Get the lineage chain from a branch back to root.
 * Returns [root, ..., parent, self].
 */
export function getLineage(workspace: BranchWorkspace, branchId: BranchId): SnapshotBranch[] {
  const lineage: SnapshotBranch[] = [];
  let current: SnapshotBranch | undefined = workspace.branches.get(branchId);
  while (current) {
    lineage.unshift(current);
    current = current.parentId ? workspace.branches.get(current.parentId) : undefined;
  }
  return lineage;
}
