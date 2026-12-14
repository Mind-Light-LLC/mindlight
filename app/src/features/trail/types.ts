import type { VerificationLevel } from '@components/ui/trust';

/**
 * Trail view types (cross-pillar timeline).
 *
 * The Trail renders one nonprofit as a single connected record across three
 * swim-lanes on a shared time axis. All shapes are explicit and read-only; no
 * `any`. DB-derived values arrive through the typed `@api` structured query
 * envelopes and are mapped into these presentational models by `utils/trailGraph`.
 */

/** The three swim-lanes, ordered top to bottom. Finances is the connective lane. */
export type TrailLaneId = 'development' | 'finances' | 'programs';

/** Fixed lane order for layout. Finances sits in the middle on purpose. */
export const TRAIL_LANE_ORDER: readonly TrailLaneId[] = ['development', 'finances', 'programs'];

/** Default cap on nodes rendered per lane. Overflow is summarised, never dumped. */
export const TRAIL_NODE_CAP_PER_LANE = 60;

/** What kind of record a node represents. Drives copy and the unlinked treatment. */
export type TrailNodeKind = 'grant' | 'money_in' | 'program';

/**
 * One node on the Trail. A node is a compact card anchored to a point on the
 * time axis (or bucketed as undated). Figures are aggregates only, never PII.
 */
export interface TrailNodeModel {
  /** Stable id, unique across all lanes (kind-prefixed source id). */
  id: string;
  /** Source row id (program id, grant id, or program id for a money-in node). */
  sourceId: string;
  lane: TrailLaneId;
  kind: TrailNodeKind;
  /** Card title, e.g. a program name or funder name. Never a donor identity. */
  title: string;
  /** Short status chip text, or null when the source has no status. */
  status: string | null;
  /** One headline figure already formatted for display, or null. */
  figureLabel: string | null;
  /** True when the figure spans more than one currency and is approximate. */
  approximate: boolean;
  /** ISO date the node anchors to, or null when the source has no usable date. */
  anchorDate: string | null;
  /**
   * Fractional horizontal position 0..1 across the time axis, or null when the
   * node is undated and rendered in the lane's Undated rail instead.
   */
  axisFraction: number | null;
  /** Verification level for the headline figure, when one is known. */
  verificationLevel?: VerificationLevel;
  /**
   * True for a node the data cannot yet connect across lanes (today: grants,
   * because `nonprofit_grants` has no program FK). Rendered visibly unlinked.
   */
  unlinked: boolean;
}

/**
 * A connective thread between two nodes in different lanes. Threads are drawn
 * ONLY where a real linkage exists in the data (today: money-in to program).
 */
export interface TrailThreadModel {
  id: string;
  /** Source node id (the upstream end, e.g. a finances money-in node). */
  fromNodeId: string;
  /** Target node id (the downstream end, e.g. a programs node). */
  toNodeId: string;
  /** Optional formatted figure carried by the thread (e.g. linked amount). */
  amountLabel: string | null;
}

/** One swim-lane plus its visible nodes and overflow accounting. */
export interface TrailLaneModel {
  id: TrailLaneId;
  label: string;
  /** Per-domain accent hex pulled from the established workspace accents. */
  accentColor: string;
  /** Nodes rendered in this lane (already capped). */
  nodes: TrailNodeModel[];
  /** Total nodes available before the cap, for the "+N more" affordance. */
  totalAvailable: number;
}

/** Active filters. Restricted/unrestricted is intentionally absent (no backing field). */
export interface TrailFilters {
  /** When set, only this lane's nodes render. */
  lane: TrailLaneId | null;
  /** When set, only nodes linked to this program id render (plus that program). */
  programId: string | null;
  /** Inclusive ISO date window start, or null for unbounded. */
  fromDate: string | null;
  /** Inclusive ISO date window end, or null for unbounded. */
  toDate: string | null;
}

/** The fully shaped, filtered Trail graph ready to render. */
export interface TrailGraph {
  lanes: TrailLaneModel[];
  threads: TrailThreadModel[];
  /** Earliest and latest anchor dates across all nodes, for the axis range. */
  axisStart: string | null;
  axisEnd: string | null;
  /** True when any currency mix made a figure approximate. */
  mixedCurrency: boolean;
}

/** Lightweight lineage for the detail rail: a node plus its connected nodes. */
export interface TrailLineage {
  node: TrailNodeModel;
  upstream: TrailNodeModel[];
  downstream: TrailNodeModel[];
}
