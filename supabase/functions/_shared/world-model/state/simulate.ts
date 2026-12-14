/**
 * Simulation — the complete what-if primitive for Phil.
 *
 * Phase 4 top-level API: given the current snapshot and a proposed action,
 * produce a preview of the resulting state plus a human-readable summary
 * of what would change.
 *
 * This is what Phil calls when a user asks "what happens if...":
 *   1. Fork the current snapshot (independent copy)
 *   2. Apply the action's effects (deterministic state transition)
 *   3. Recompute rollups (derived fields stay consistent)
 *   4. Diff against the original (what changed?)
 *   5. Summarize for the user
 *
 * The original snapshot is never modified. The resulting SimulationResult
 * contains everything needed for Phil to explain the impact and for the
 * proposeAction flow to show a preview before committing.
 */

import type { WorldModelSnapshot } from '../domain/snapshot.ts';
import type { ActionDescriptor } from './effects.ts';
import type { SimulationResult } from './transition.ts';
import { forkSnapshot } from './fork.ts';
import { applyEffects } from './transition.ts';
import { diffSnapshots, summarizeDiff } from './diff.ts';
import { recomputeRollups } from './rollups.ts';

/**
 * Full simulation with rollup recomputation.
 *
 * Unlike raw `simulateAction` (from transition.ts), this also recomputes
 * orgRollup and programRollups after applying effects, ensuring derived
 * numbers (active program count, donation totals, etc.) reflect the mutation.
 */
export function simulate(original: WorldModelSnapshot, action: ActionDescriptor): SimulationResult {
  const forked = forkSnapshot(original);
  const errors = applyEffects(forked, action.effects);

  // Recompute derived fields on the resulting snapshot
  recomputeRollups(forked);

  // Diff after rollup recomputation (captures rollup changes too)
  const diff = diffSnapshots(original, forked);

  return {
    snapshot: forked,
    diff,
    action,
    ok: errors.length === 0,
    errors,
  };
}

/**
 * Simulate and produce a human-readable impact summary.
 *
 * Returns a plain string suitable for Phil to include in a response,
 * e.g., "programs: +1; orgRollup changed (activePrograms)"
 */
export function simulateWithSummary(
  original: WorldModelSnapshot,
  action: ActionDescriptor,
): { result: SimulationResult; summary: string } {
  const result = simulate(original, action);
  const summary = summarizeDiff(result.diff);
  return { result, summary };
}
