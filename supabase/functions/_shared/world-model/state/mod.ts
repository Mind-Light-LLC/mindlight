/**
 * State layer barrel — forkable snapshot primitives + transition function.
 *
 * Phase 3: enables hypothetical branching of nonprofit state for
 * what-if planning, scenario comparison, and safe action preview.
 *
 * Phase 4: deterministic transition function — apply effects to a forked
 * snapshot, recompute rollups, and produce diffs. Phil can now simulate
 * the result of any action before committing it.
 */

// Fork (deep-copy)
export { forkSnapshot } from './fork.ts';

// Diff (change detection)
export { diffSnapshots, isDiffEmpty, summarizeDiff } from './diff.ts';
export type {
  SnapshotDiff,
  CollectionDiff,
  ScalarDiff,
  EntityChange,
  EntityModification,
} from './diff.ts';

// Branch (lineage tracking)
export {
  createRootBranch,
  forkBranch,
  createWorkspace,
  forkInWorkspace,
  getLineage,
} from './branch.ts';
export type { BranchId, SnapshotBranch, BranchWorkspace } from './branch.ts';

// Serialization (JSON-safe transport)
export { serializeSnapshot, deserializeSnapshot, roundTripSnapshot } from './serialize.ts';
export type { SerializedSnapshot } from './serialize.ts';

// Effects (Phase 4 — declarative state mutations)
export type {
  Effect,
  AddEntityEffect,
  RemoveEntityEffect,
  UpdateEntityEffect,
  UpdateScalarEffect,
  ActionDescriptor,
  CollectionName,
  ScalarFieldName,
} from './effects.ts';

// Transition function (Phase 4 — apply effects to snapshot)
export { applyEffect, applyEffects, simulateAction } from './transition.ts';
export type { SimulationResult, EffectError } from './transition.ts';

// Simulation (Phase 4 — full what-if with rollup recomputation)
export { simulate, simulateWithSummary } from './simulate.ts';

// Rollup recomputation (Phase 4 — derived field consistency)
export { recomputeOrgRollup, recomputeProgramRollups, recomputeRollups } from './rollups.ts';
