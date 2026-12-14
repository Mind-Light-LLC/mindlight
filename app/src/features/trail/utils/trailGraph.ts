import type { DonationsSummary, StructuredGrant, StructuredProgram } from '@api';
import { TRAIL_LANE_ACCENT, TRAIL_LANE_LABEL } from '../trailTokens';
import {
  TRAIL_LANE_ORDER,
  TRAIL_NODE_CAP_PER_LANE,
  type TrailFilters,
  type TrailGraph,
  type TrailLaneId,
  type TrailLaneModel,
  type TrailLineage,
  type TrailNodeModel,
  type TrailThreadModel,
} from '../types';

/**
 * Pure mapping from the Wave 0 structured aggregates to the Trail render graph.
 *
 * Read-only and side-effect free: it never fetches, mutates, or writes. It only
 * draws cross-lane threads that the data actually supports. Today the single
 * real cross-lane linkage is donations to program (`DonationsSummary.byProgram`,
 * keyed by `program_id`). Grants carry no program FK yet, so grant nodes are
 * marked `unlinked` and no funder to program thread is fabricated.
 */

export interface BuildTrailGraphInput {
  programs: StructuredProgram[];
  grants: StructuredGrant[];
  donations: DonationsSummary | null;
  filters: TrailFilters;
  /** Per-lane node cap. Defaults to the shared constant. */
  cap?: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Parse an ISO-ish date to epoch ms, or null when unusable. */
function toEpoch(value: string | null): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/** Compact currency-free integer formatting for headline figures. */
function formatAmount(amount: number, approximate: boolean): string {
  const rounded = Math.round(amount);
  const grouped = rounded.toLocaleString('en-US');
  return approximate ? `~${grouped}` : grouped;
}

/** Within an inclusive ISO window. Undated nodes are never excluded by date. */
function withinWindow(anchorDate: string | null, from: string | null, to: string | null): boolean {
  const ms = toEpoch(anchorDate);
  if (ms === null) return true;
  const fromMs = toEpoch(from);
  const toMs = toEpoch(to);
  if (fromMs !== null && ms < fromMs) return false;
  if (toMs !== null && ms > toMs) return false;
  return true;
}

/** Map programs to programs-lane nodes. Anchor: startDate. */
function buildProgramNodes(programs: StructuredProgram[]): TrailNodeModel[] {
  return programs.map((program) => ({
    id: `program:${program.id}`,
    sourceId: program.id,
    lane: 'programs' as const,
    kind: 'program' as const,
    title: program.name,
    status: program.status,
    figureLabel:
      typeof program.budget === 'number' ? `Budget ${formatAmount(program.budget, false)}` : null,
    approximate: false,
    anchorDate: program.startDate,
    axisFraction: null,
    unlinked: false,
  }));
}

/** Map workspace grants to development-lane nodes. Anchor: deadline. Always unlinked today. */
function buildGrantNodes(grants: StructuredGrant[]): TrailNodeModel[] {
  return grants.map((grant) => ({
    id: `grant:${grant.id}`,
    sourceId: grant.id,
    lane: 'development' as const,
    kind: 'grant' as const,
    title: grant.funderName || grant.grantName || grant.title || 'Grant',
    status: grant.status,
    figureLabel:
      typeof grant.amountRequested === 'number'
        ? `Requested ${formatAmount(grant.amountRequested, false)}`
        : null,
    approximate: false,
    anchorDate: grant.deadline,
    axisFraction: null,
    // No program FK in the data yet: grants cannot be connected, so mark unlinked.
    unlinked: true,
  }));
}

/**
 * Map the donations-by-program aggregate to one finances money-in node per
 * program that received completed donations. These are the ONLY nodes that
 * carry a real cross-lane thread (to their program).
 */
function buildMoneyInNodes(
  donations: DonationsSummary | null,
  programById: Map<string, StructuredProgram>,
): TrailNodeModel[] {
  if (!donations) return [];
  const approximate = donations.mixedCurrency;
  return donations.byProgram.map((entry) => {
    const program = programById.get(entry.programId);
    return {
      id: `money_in:${entry.programId}`,
      sourceId: entry.programId,
      lane: 'finances' as const,
      kind: 'money_in' as const,
      title: program ? `Donations to ${program.name}` : 'Program donations',
      status: `${entry.completedCount} completed`,
      figureLabel: formatAmount(entry.completedSum, approximate),
      approximate,
      // Finances nodes inherit the program's anchor date so they sit in time.
      anchorDate: program?.startDate ?? null,
      axisFraction: null,
      unlinked: false,
    };
  });
}

/** REAL threads: each money-in node links to its program node. */
function buildThreads(
  moneyInNodes: TrailNodeModel[],
  programNodeIds: Set<string>,
): TrailThreadModel[] {
  const threads: TrailThreadModel[] = [];
  for (const node of moneyInNodes) {
    const programNodeId = `program:${node.sourceId}`;
    if (!programNodeIds.has(programNodeId)) continue;
    threads.push({
      id: `thread:${node.id}->${programNodeId}`,
      fromNodeId: node.id,
      toNodeId: programNodeId,
      amountLabel: node.figureLabel,
    });
  }
  return threads;
}

/** Assign axisFraction 0..1 to dated nodes given the global date range. */
function positionNodes(nodes: TrailNodeModel[], minMs: number, maxMs: number): void {
  const span = maxMs - minMs;
  for (const node of nodes) {
    const ms = toEpoch(node.anchorDate);
    if (ms === null) {
      node.axisFraction = null;
      continue;
    }
    node.axisFraction = span > 0 ? (ms - minMs) / span : 0;
  }
}

/** Apply the program filter: keep the program plus the finances node tied to it. */
function passesProgramFilter(node: TrailNodeModel, programId: string | null): boolean {
  if (!programId) return true;
  if (node.lane === 'programs' || node.lane === 'finances') {
    return node.sourceId === programId;
  }
  // Development (grants) cannot be tied to a program yet: hide under a program
  // filter rather than imply a linkage we do not have.
  return false;
}

/**
 * Build the full, filtered Trail graph. Pure. Caps each lane and reports the
 * pre-cap total so the UI can show a "+N more" affordance.
 */
export function buildTrailGraph(input: BuildTrailGraphInput): TrailGraph {
  const cap = input.cap && input.cap > 0 ? Math.floor(input.cap) : TRAIL_NODE_CAP_PER_LANE;
  const programById = new Map(input.programs.map((program) => [program.id, program]));

  const programNodes = buildProgramNodes(input.programs);
  const grantNodes = buildGrantNodes(input.grants);
  const moneyInNodes = buildMoneyInNodes(input.donations, programById);

  const programNodeIds = new Set(programNodes.map((node) => node.id));
  const threads = buildThreads(moneyInNodes, programNodeIds);

  const allNodes = [...programNodes, ...grantNodes, ...moneyInNodes];

  // Global date range across dated nodes, for axis positioning.
  const epochs = allNodes
    .map((node) => toEpoch(node.anchorDate))
    .filter((ms): ms is number => ms !== null);
  const minMs = epochs.length ? Math.min(...epochs) : 0;
  const maxMs = epochs.length ? Math.max(...epochs) : 0;
  positionNodes(allNodes, minMs, maxMs);

  const byLane: Record<TrailLaneId, TrailNodeModel[]> = {
    development: grantNodes,
    finances: moneyInNodes,
    programs: programNodes,
  };

  const lanes: TrailLaneModel[] = TRAIL_LANE_ORDER.map((laneId) => {
    const filtered = byLane[laneId].filter(
      (node) =>
        (!input.filters.lane || input.filters.lane === laneId) &&
        passesProgramFilter(node, input.filters.programId) &&
        withinWindow(node.anchorDate, input.filters.fromDate, input.filters.toDate),
    );
    // Stable sort: dated ascending, undated last.
    filtered.sort((a, b) => {
      const aMs = toEpoch(a.anchorDate);
      const bMs = toEpoch(b.anchorDate);
      if (aMs === null && bMs === null) return a.title.localeCompare(b.title);
      if (aMs === null) return 1;
      if (bMs === null) return -1;
      return aMs - bMs;
    });
    return {
      id: laneId,
      label: TRAIL_LANE_LABEL[laneId],
      accentColor: TRAIL_LANE_ACCENT[laneId],
      nodes: filtered.slice(0, cap),
      totalAvailable: filtered.length,
    };
  });

  return {
    lanes,
    threads,
    axisStart: epochs.length ? new Date(minMs).toISOString() : null,
    axisEnd: epochs.length ? new Date(maxMs).toISOString() : null,
    mixedCurrency: Boolean(input.donations?.mixedCurrency),
  };
}

/** Build the lineage (upstream + downstream) for a selected node id. Pure. */
export function buildLineage(graph: TrailGraph, nodeId: string | null): TrailLineage | null {
  if (!nodeId) return null;
  const allNodes = graph.lanes.flatMap((lane) => lane.nodes);
  const byId = new Map(allNodes.map((node) => [node.id, node]));
  const node = byId.get(nodeId);
  if (!node) return null;

  const upstream: TrailNodeModel[] = [];
  const downstream: TrailNodeModel[] = [];
  for (const thread of graph.threads) {
    if (thread.toNodeId === nodeId) {
      const from = byId.get(thread.fromNodeId);
      if (from) upstream.push(from);
    }
    if (thread.fromNodeId === nodeId) {
      const to = byId.get(thread.toNodeId);
      if (to) downstream.push(to);
    }
  }
  return { node, upstream, downstream };
}

/** Ids in a node's lifted lineage (the node plus everything a thread connects). Pure. */
export function lineageNodeIds(graph: TrailGraph, nodeId: string | null): Set<string> {
  const ids = new Set<string>();
  if (!nodeId) return ids;
  ids.add(nodeId);
  for (const thread of graph.threads) {
    if (thread.fromNodeId === nodeId) {
      ids.add(thread.toNodeId);
      ids.add(thread.fromNodeId);
    }
    if (thread.toNodeId === nodeId) {
      ids.add(thread.fromNodeId);
      ids.add(thread.toNodeId);
    }
  }
  return ids;
}

/** Days spanned by the axis range, or 0 when fewer than two dated nodes exist. */
export function axisSpanDays(graph: TrailGraph): number {
  const start = toEpoch(graph.axisStart);
  const end = toEpoch(graph.axisEnd);
  if (start === null || end === null) return 0;
  return Math.max(0, Math.round((end - start) / MS_PER_DAY));
}
