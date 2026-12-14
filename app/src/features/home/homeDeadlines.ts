import type { TrailGraph, TrailNodeModel } from '@features/trail';
import type { DeadlineItem } from '@lib/needsYou';

/**
 * Pure derivation of upcoming deadlines from the already-loaded Trail graph.
 *
 * No new fetch: the Home graph already carries every node with its `anchorDate`.
 * Today the only deadline-bearing node is a grant (a `grant` node's anchor IS
 * the grant deadline; see `trailGraph.buildGrantNodes`). Program and money-in
 * nodes anchor to a start date, not a deadline, so they are not surfaced here.
 * When the graph later carries event or task deadline nodes, add their kinds to
 * `DEADLINE_NODE_KINDS` and this derivation picks them up with no other change.
 *
 * "Upcoming" means an anchor date that is today or later (past-due grant nodes
 * are left to the Trail rather than nagged in the inbox). Nodes with no usable
 * date are skipped. Nothing here reads tier, payment, or partnership signals.
 */

/** Node kinds whose `anchorDate` represents a real deadline (not a start date). */
const DEADLINE_NODE_KINDS = new Set<TrailNodeModel['kind']>(['grant']);

/** The workspace tab a deadline of each kind deep-links to. */
const DEADLINE_TARGET_TAB: Partial<Record<TrailNodeModel['kind'], string>> = {
  grant: 'grants',
};

export interface DeriveHomeDeadlinesInput {
  graph: TrailGraph;
  /** Injected clock for deterministic tests; defaults to now. */
  now?: Date;
}

/** Parse an ISO-ish date to epoch ms, or null when unusable. */
function toEpoch(value: string | null): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function deriveHomeDeadlines(input: DeriveHomeDeadlinesInput): DeadlineItem[] {
  const { graph } = input;
  const nowMs = (input.now ?? new Date()).getTime();
  // Compare against the start of today so an item due later today still counts.
  const startOfTodayMs = nowMs - (nowMs % 86_400_000);

  const deadlines: DeadlineItem[] = [];
  for (const lane of graph.lanes) {
    for (const node of lane.nodes) {
      if (!DEADLINE_NODE_KINDS.has(node.kind)) continue;
      const dueMs = toEpoch(node.anchorDate);
      if (dueMs === null || dueMs < startOfTodayMs) continue;
      deadlines.push({
        id: node.id,
        title: node.title,
        dueAt: node.anchorDate,
        targetTab: DEADLINE_TARGET_TAB[node.kind] ?? null,
      });
    }
  }
  return deadlines;
}
