/**
 * Phil memory-graph projection types (Edge / Deno runtime). Build-plan 4.3.
 *
 * The shared value shapes the PURE deriver (`deriver.ts`) and the I/O rebuild port
 * (`memoryGraph/rebuild.ts`) exchange. This file has NO I/O, NO DB, NO
 * provider, NO `any`, NO em dashes.
 *
 * Per MEMORY_ARCHITECTURE.md section 4 the graph combines deterministic structural
 * edges over durable assertions with Governed-REALM extracted and reconsolidated edges
 * carried in `phil_memory_graph_edges.metadata` while keeping the live DB `edge_type`
 * CHECK constraint intact.
 *
 * Consumed by the deriver (a pure leaf) and re-exported from `../mod.ts` for the
 * port + tests, per the spine-barrel rule.
 */

/** The two durable endpoint tables an edge can connect. Matches the DB CHECK. */
export type MemoryNodeKind = 'memory_entry' | 'field_fact';

/** The closed DB `edge_type` relation set. Matches the DB `edge_type` CHECK. */
export type MemoryEdgeType = 'same_field' | 'supersedes' | 'same_source' | 'co_subject';

/** How an edge entered or evolved inside the Governed-REALM memory graph. */
export type MemoryEdgeOrigin = 'structural' | 'extracted' | 'reconsolidated';

/** Cognitive graph layer carried in `phil_memory_graph_edges.metadata.layer`. */
export type MemoryEdgeLayer = 'structural' | 'logical' | 'causal' | 'taxonomic' | 'associative';

/** Closed Governed-REALM predicate vocabulary (4 structural + 12 cognitive predicates). */
export type RealmEdgePredicate =
  | 'supersedes'
  | 'same_field'
  | 'co_subject'
  | 'same_source'
  | 'constrains'
  | 'verifies'
  | 'implies'
  | 'contradicts'
  | 'enables'
  | 'triggers'
  | 'results_in'
  | 'precedes'
  | 'comprises'
  | 'summarizes'
  | 'contextualizes'
  | 'correlates';

/** Allowed scalar values inside `DerivedMemoryEdge.metadata`. */
export type MemoryEdgeMetadataValue = string | number | boolean;

/**
 * A minimal, decoupled view of one durable memory record, normalized by the I/O
 * layer from either `phil_memory_entries` (kind 'memory_entry') or
 * `nonprofit_field_facts` (kind 'field_fact'). The deriver reads ONLY these fields;
 * it never touches a live row. Every field is optional except the node identity,
 * because a real durable row may legitimately lack any given structural signal.
 */
export interface MemoryGraphNode {
  /** Which durable table this node lives in. */
  kind: MemoryNodeKind;
  /** The durable row id (a uuid). The node identity within its kind. */
  id: string;
  /**
   * The normalized field / subject path this record resolves or describes (e.g.
   * `mission.primary_population`). For a field_fact this is its `field_key`; for a
   * memory_entry it is a field path carried in the structured payload, when present.
   * Drives `same_field`.
   */
  fieldKey?: string | null;
  /**
   * The id of the OLDER record this record supersedes, when this record is a newer
   * winner. For a memory_entry this is `supersedes_id`; for a field_fact the chain
   * is expressed the other way (the older row points forward via `superseded_by`),
   * so the I/O layer normalizes BOTH directions into this single newer -> older
   * pointer. Drives `supersedes`.
   */
  supersedesId?: string | null;
  /**
   * A concrete provenance source key (e.g. `asset:<uuid>`, `record:<id>`,
   * `conv:<uuid>`, `trail:<id>`, or `irs_990`). Generic capture/pipeline labels are
   * rejected so unrelated memories never form noise cliques. Null when absent.
   */
  sourceKey?: string | null;
  /**
   * The structured subject ids this record references (e.g. a program id, a grant
   * id), read from the structured payload / provenance. Two records that reference
   * the same subject id are linked `co_subject`. Empty when none.
   */
  subjectIds?: readonly string[];
}

/**
 * One directed memory-graph edge. The pure deriver emits structural edges; the
 * rebuild port merges them with surviving REALM learned edges and maps them onto
 * `phil_memory_graph_edges` rows (adding `nonprofit_id`).
 */
export interface DerivedMemoryEdge {
  srcKind: MemoryNodeKind;
  srcId: string;
  dstKind: MemoryNodeKind;
  dstId: string;
  edgeType: MemoryEdgeType;
  /** Edge weight in [0,1] (fixed structural constant or reconsolidated weight). */
  weight: number;
  /** Bounded structural detail and REALM metadata; never PII. */
  metadata: Record<string, MemoryEdgeMetadataValue>;
}

/** Tunable derivation caps (the single edit point for the graph blast radius). */
export interface MemoryGraphDeriveCaps {
  /** Max out-edges kept per source node (bounds a hub node). */
  maxEdgesPerNode: number;
  /** Max total edges kept for one org's rebuild (absolute ceiling). */
  maxEdgesTotal: number;
}
