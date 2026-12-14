/**
 * ═══════════════════════════════════════════════════════════════════════════
 * VERIFIED-DATA API  -  the field-fact resolver (build-plan 4.2)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * The unified verified-org-data layer: the write-time precedence projection over the Memory Assertion
 * model. One `nonprofit_field_facts` row is the resolved winning value for one (nonprofit, field); this
 * surface resolves competing assertions for a field and PLANS the bi-temporal upsert that keeps the live
 * winner correct (invalidate-don't-delete). Spec: docs/engineering/MEMORY_ARCHITECTURE.md section 2
 * (semantic layer), section 5 step 3 (bi-temporal conflict resolution), section 9 step 2, section 10
 * decision 4 (UNIFIED scope: the verified org data is the moat, the W3C VC grounding layer).
 *
 * SCORE-INTEGRITY NON-NEGOTIABLE: precedence ranks ONLY by provided>inferred, then the L0..L4 verification
 * ladder, then recency, then a deterministic content-hash tiebreak. NEVER by tier, payment, or partnership.
 * A hard conflict (two equally-ranked provided sources disagreeing) is NOT silently resolved; it routes to
 * the phil_suggested_edits arbiter for a human decision.
 *
 * WIRING STATUS (read before extending):
 *   - The resolver (`resolveFieldFact`) and the projection planner (`planFieldFactProjection`) are PURE and
 *     fully tested. `resolveFieldFactForField` below READS the current live winner (members may read under
 *     RLS) and returns the resolution + the upsert PLAN.
 *   - It does NOT write `nonprofit_field_facts`. That table is RLS default-deny for app roles (members read;
 *     writes are service-role / Edge only, per migration 20260618063257). Applying the plan
 *     (close-prior-winner + insert-new-winner, or enqueue-arbitration) is the DOCUMENTED wiring point: a
 *     service-role Edge action (the same seam `intelligenceApi.createWorkItem` uses via
 *     `invokePhilAction('work-item-create')`). Wiring that live mutation is deferred to keep this slice's
 *     blast radius bounded; the plan this returns is exactly what that Edge writer applies in one
 *     transaction. See `fieldFactProjection.ts` for the op shapes.
 *
 * Usage:
 *   import { verifiedDataApi } from '@/api';
 *   const { data, error } = await verifiedDataApi.resolveFieldFactForField({
 *     nonprofitId,
 *     field: 'mission.primary_population',
 *     incoming,            // a FieldFactCandidate built from the new assertion
 *   });
 *   // data.plan is the bi-temporal upsert plan a service-role writer applies.
 *
 * No `any`.
 */

import api from '@api/client';
import {
  resolveFieldFact,
  type FieldFactCandidate,
  type FieldFactResolution,
} from './intelligence/fieldFactResolver';
import {
  planFieldFactProjection,
  type FieldFactProjectionPlan,
  type LiveFieldFact,
  type ProjectionClock,
} from './intelligence/fieldFactProjection';

export type {
  FieldFactCandidate,
  FieldFactResolution,
  FieldFactResolved,
  FieldFactNeedsArbitration,
  FieldFactEmpty,
  FieldFactWinReason,
} from './intelligence/fieldFactResolver';
export type {
  FieldFactProjectionInput,
  FieldFactProjectionPlan,
  AppliedProjectionPlan,
  NoChangeProjectionPlan,
  ArbitrationProjectionPlan,
  LiveFieldFact,
  NewFieldFactRow,
  CloseWinnerOp,
  InsertWinnerOp,
  EnqueueArbitrationOp,
  ProjectionClock,
} from './intelligence/fieldFactProjection';

/** Standard `{ data, error }` envelope used across the API surface. */
type ApiResult<T> = { data: T; error: null } | { data: null; error: unknown };

/** Input to a single-field resolve-and-plan call. */
export type ResolveFieldFactInput = {
  nonprofitId: string;
  field: string;
  /** The new / updated assertion for this field, reduced to the precedence signals. */
  incoming: FieldFactCandidate;
  /**
   * Clock for the supersession / recorded-at instants. Injectable so callers and tests are deterministic;
   * defaults to wall-clock UTC ISO in production.
   */
  clock?: ProjectionClock;
};

/** What a resolve-and-plan call returns: the resolution and the bi-temporal upsert plan to apply. */
export type ResolveFieldFactOutput = {
  field: string;
  resolution: FieldFactResolution;
  plan: FieldFactProjectionPlan;
};

/** The `nonprofit_field_facts` columns the planner needs from the current live winner. */
const LIVE_WINNER_COLUMNS =
  'id, value, value_structured, provenance, verification_level, provided_or_inferred, confidence, observed_at, valid_from, content_hash' as const;

/** Default production clock: wall-clock UTC ISO 8601. Replaced by an injected clock under test. */
const defaultClock: ProjectionClock = () => new Date().toISOString();

type LiveWinnerRow = {
  id: string;
  value: string | null;
  value_structured: unknown;
  provenance: unknown;
  verification_level: string;
  provided_or_inferred: string;
  confidence: number | string | null;
  observed_at: string;
  valid_from: string;
  content_hash: string | null;
};

/** Narrow the DB level/label strings back to the resolver's literal unions (DB CHECKs guarantee validity). */
function toCandidate(row: LiveWinnerRow): LiveFieldFact {
  const candidate: FieldFactCandidate = {
    assertionId: row.id,
    value: row.value ?? '',
    valueStructured: row.value_structured,
    providedOrInferred: row.provided_or_inferred as FieldFactCandidate['providedOrInferred'],
    verificationLevel: row.verification_level as FieldFactCandidate['verificationLevel'],
    confidence: typeof row.confidence === 'number' ? row.confidence : Number(row.confidence ?? 0),
    observedAt: row.observed_at,
    validFrom: row.valid_from,
    contentHash: row.content_hash ?? '',
    provenance: row.provenance,
  };
  return { id: row.id, candidate };
}

/**
 * Read the current live winner for (nonprofitId, field), run the precedence resolver against the incoming
 * assertion, and return the resolution plus the bi-temporal upsert PLAN. Does not mutate
 * `nonprofit_field_facts` (service-role / Edge applies the plan; see the WIRING STATUS note above).
 */
async function resolveFieldFactForField(
  input: ResolveFieldFactInput,
): Promise<ApiResult<ResolveFieldFactOutput>> {
  const { nonprofitId, field, incoming } = input;
  const clock = input.clock ?? defaultClock;

  const { data, error } = await api.supabase
    .from('nonprofit_field_facts')
    .select(LIVE_WINNER_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .eq('field_key', field)
    .is('valid_to', null)
    .maybeSingle();

  if (error) return { data: null, error };

  const currentWinner = data ? toCandidate(data as LiveWinnerRow) : null;
  const plan = planFieldFactProjection({ nonprofitId, field, incoming, currentWinner }, clock);

  return { data: { field, resolution: plan.resolution, plan }, error: null };
}

/**
 * Public verified-data surface. Pure precedence primitives (resolve / plan) plus the resolve-and-plan
 * reader. The actual `nonprofit_field_facts` mutation is a service-role / Edge writer (documented wiring
 * point), so this surface deliberately exposes no direct-write method from the browser client.
 */
export const verifiedDataApi = {
  /** Resolve the winning value for one field from its competing assertions (pure). */
  resolveFieldFact,
  /** Plan the bi-temporal upsert for an incoming assertion against a known live winner (pure). */
  planFieldFactProjection,
  /** Read the live winner, resolve against an incoming assertion, return the resolution + upsert plan. */
  resolveFieldFactForField,
};

export { resolveFieldFact, planFieldFactProjection, resolveFieldFactForField };
