/**
 * Entity resolution cascade - shared types.
 *
 * NON-PII entities only (programs, grants, funders). Donor and beneficiary
 * dedup is the held PII wave (privacy-preserving record linkage / Bloom
 * filters) and is intentionally NOT representable as a `ResolvableEntityKind`.
 *
 * A merge is a governed write. The cascade produces typed decisions and routes
 * every write through a `GovernanceGateway`; it never mutates nonprofit rows
 * directly and never merges an uncertain pair without a work item.
 *
 * No `any`. All shapes here are strict.
 */

import type { SourceAttributionMap } from '@/types/provenance';

// ── Entity kinds ────────────────────────────────────────────────────────────

/** NON-PII entity kinds the cascade is allowed to reconcile. Closed set. */
export type ResolvableEntityKind = 'program' | 'grant' | 'funder';

/**
 * Entity kinds that are explicitly held back for the PII wave. Requesting one
 * returns a not-supported result; it is never scored or merged here.
 */
export type UnsupportedEntityKind = 'donor' | 'beneficiary';

/** All entity kinds a caller might ask for (supported plus held). */
export type RequestedEntityKind = ResolvableEntityKind | UnsupportedEntityKind;

/** Deterministic exact-match keys. NON-PII identifiers only. */
export interface EntityExactKeys {
  /** IRS Employer Identification Number (org-level, NOT a person). */
  ein?: string | null;
  /** Stable external system id (grant id, funder id, program code). */
  externalId?: string | null;
  /** Optional canonical URL used as a deterministic key when present. */
  canonicalUrl?: string | null;
}

/**
 * A single NON-PII record the cascade can reconcile. `attributions` carries the
 * per-field provenance (Wave 0 contract) used for survivorship.
 */
export interface ResolvableEntity {
  id: string;
  kind: ResolvableEntityKind;
  nonprofitId: string;
  /** Display name; the primary fuzzy signal. */
  name: string;
  /** Deterministic keys; any exact match short-circuits to a high score. */
  exactKeys?: EntityExactKeys;
  /** Arbitrary NON-PII scalar attributes considered for survivorship. */
  attributes?: Record<string, string | number | boolean | null>;
  /** Per-field provenance keyed by attribute name. */
  attributions?: SourceAttributionMap;
}

// ── Candidates and scoring ────────────────────────────────────────────────────

/** A blocked candidate pair worth scoring (output of candidate generation). */
export interface EntityCandidatePair {
  left: ResolvableEntity;
  right: ResolvableEntity;
  /** Why the pair was blocked together (shared block key). */
  blockKey: string;
}

/** Signals that fed a pair score, kept for explainability and audit. */
export interface EntityPairSignals {
  /** True when an exact key matched (EIN, externalId, canonicalUrl). */
  exactKeyMatch: boolean;
  /** Which exact key matched, when any. */
  matchedKey: keyof EntityExactKeys | null;
  /** Normalized-name equality. */
  nameKeyMatch: boolean;
  /** Token Jaccard over normalized name tokens (0..1). */
  tokenJaccard: number;
  /** Jaro-Winkler over normalized names (0..1). */
  jaroWinkler: number;
}

/** Score for a single pair. All components are 0..1. */
export interface EntityPairScore {
  /** 1 when a deterministic key matches, else 0. */
  deterministic: number;
  /** Blended fuzzy name-key score, 0..1. */
  fuzzy: number;
  /** Combined score used for threshold routing, 0..1. */
  combined: number;
  signals: EntityPairSignals;
}

/** Confidence band a scored pair falls into. */
export type MergeBand = 'auto_merge' | 'human_merge' | 'distinct';

/** Confidence thresholds for band routing. `autoMergeAt` must exceed `humanMergeAt`. */
export interface ReconcileThresholds {
  /** Strictly-above this combined score auto-merges. */
  autoMergeAt: number;
  /** At-or-above this (and not above `autoMergeAt`) queues for a human. */
  humanMergeAt: number;
}

// ── Adjudication ──────────────────────────────────────────────────────────────

/** Verdict an LLM adjudicator can return for an ambiguous pair. */
export type AdjudicationVerdict = 'same' | 'different' | 'uncertain';

/** Structured adjudication outcome with a short rationale for audit. */
export interface AdjudicationResult {
  verdict: AdjudicationVerdict;
  /** Adjudicator confidence, 0..1. */
  confidence: number;
  /** Short rationale; no PII. */
  rationale: string;
}

/**
 * LLM adjudicator injection point. Called only for the ambiguous band. Must be
 * deterministic-safe: on throw or unavailability the cascade fails safe to the
 * human-merge queue (it never auto-merges on adjudicator error).
 */
export type EntityAdjudicator = (
  pair: EntityCandidatePair,
  score: EntityPairScore,
) => Promise<AdjudicationResult>;

// ── Survivorship ──────────────────────────────────────────────────────────────

/** Which side won a field, and why. */
export interface SurvivorshipFieldResolution {
  field: string;
  /** `'left'` or `'right'`, identifying the winning record. */
  winner: 'left' | 'right';
  /** Reason the winner was chosen (ladder rank, confidence, recency, incumbent). */
  reason: string;
}

/** The merged attribute set plus a per-field provenance trail. */
export interface SurvivorshipResult {
  /** The surviving (merged) attribute values, keyed by field. */
  merged: Record<string, string | number | boolean | null>;
  /** Merged per-field provenance (winning side's attribution per field). */
  attributions: SourceAttributionMap;
  /** Per-field winner decisions, for audit. */
  resolutions: SurvivorshipFieldResolution[];
}

// ── Decisions and governance ───────────────────────────────────────────────────

/** A routed decision for one candidate pair. */
export interface MergeDecision {
  pair: EntityCandidatePair;
  score: EntityPairScore;
  band: MergeBand;
  /** Present when the pair was adjudicated by the LLM stage. */
  adjudication?: AdjudicationResult;
  /** Survivorship plan; present for `auto_merge` and `human_merge` bands. */
  survivorship?: SurvivorshipResult;
}

/** Context threaded into governance writes (audit / approval routing). */
export interface ReconcileContext {
  nonprofitId: string;
  /** Optional user id for audit and approval routing. */
  userId?: string | null;
  /** Optional Phil conversation id linking the work item to a thread. */
  conversationId?: string | null;
  /** Optional task id. */
  taskId?: string | null;
}

/** Result of routing a single decision through governance. */
export interface GovernanceOutcome {
  applied: boolean;
  /** Created work item id, when a work item was enqueued. */
  workItemId?: string | null;
  /** Human-readable message for the caller. */
  message: string;
  /** Error string when the governed write failed; nothing is silently merged. */
  error?: string;
}

/**
 * Governance gateway. The cascade routes every write through this. The default
 * adapter creates a `phil_work_items` row through the existing `assistantActions`
 * governed path. Injectable so tests can use a fake and never hit the network.
 */
export interface GovernanceGateway {
  /** Enqueue an ambiguous pair as a human-merge queue work item. */
  enqueueHumanMerge(decision: MergeDecision, ctx: ReconcileContext): Promise<GovernanceOutcome>;
  /**
   * Record a high-confidence merge. Still routes through a governed work item
   * (approval-gated) and records an audit entry; never a silent direct write.
   */
  recordAutoMerge(decision: MergeDecision, ctx: ReconcileContext): Promise<GovernanceOutcome>;
}

// ── Reconcile input / result ───────────────────────────────────────────────────

/** Input to a reconcile run. */
export interface ReconcileInput {
  /** Which kind is being reconciled. Donor / beneficiary are refused. */
  kind: RequestedEntityKind;
  /** The NON-PII record set. */
  records: ResolvableEntity[];
  /** Context for governance writes. */
  context: ReconcileContext;
  /** Optional threshold override. */
  thresholds?: ReconcileThresholds;
}

/** Injectable dependencies for a reconcile run (all optional; safe defaults). */
export interface ReconcileDeps {
  gateway?: GovernanceGateway;
  adjudicator?: EntityAdjudicator;
  thresholds?: ReconcileThresholds;
}

/** Returned when a held PII kind is requested. */
export interface UnsupportedReconcileResult {
  supported: false;
  kind: UnsupportedEntityKind;
  reason: string;
  /** Pointer to the wave that owns this work. */
  heldWave: 'pprl-bloom-filters';
}

/** Returned for a supported NON-PII reconcile run. */
export interface SupportedReconcileResult {
  supported: true;
  kind: ResolvableEntityKind;
  thresholds: ReconcileThresholds;
  decisions: MergeDecision[];
  autoMerged: GovernanceOutcome[];
  queuedForHuman: GovernanceOutcome[];
  distinctCount: number;
}

export type ReconcileResult = SupportedReconcileResult | UnsupportedReconcileResult;
