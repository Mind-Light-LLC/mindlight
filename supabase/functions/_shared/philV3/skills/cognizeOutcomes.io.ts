/**
 * Phil cognize-outcomes pure io (Edge / Deno runtime).
 *
 * Slice 11 (learn): the side-effect-free half of the verified-outcome read seam.
 * Per the `<skill>.io.ts` pattern this module is PURE: no I/O, no provider, no
 * DB, no `any`. It declares:
 *   - the injectable `CognizeOutcomeSource` interface the cognize port consumes
 *     (so the real `createOutcomeSourcePort` in `phil/lib/` and the test fakes
 *     both implement one shape),
 *   - the closed `OUTCOME_PRIOR_MAP` table: which `(action_kind, divergence.kind)`
 *     pair validates which world-model prior. This is the SINGLE edit point. The
 *     stored `phil_prediction_feedback` row does NOT carry a `priorId` / `domain`
 *     (the world-model `OutcomeObservation` requires both, and the shipped adapter
 *     makes the caller supply them), so a row whose pair is NOT in this table is
 *     SKIPPED, never mapped to a guessed prior. We never fabricate a prior the row
 *     does not name.
 *   - the pure `mapFeedbackRowsToObservations(rows, parentByOutcomeId)` helper that
 *     resolves each row's `{ priorId, domain }` from the table, groups rows by that
 *     resolution, and calls the SHIPPED `outcomeFeedbackToObservations` adapter per
 *     group (so the verification weighting + never-invent-a-number guarantees are
 *     inherited unchanged), and
 *   - the bounded `OUTCOME_SOURCE_CAPS` read window.
 *
 * This module adds NO posterior / dynamics math. The world-model
 * `OutcomeObservation` / `OutcomeMappingOptions` / `PredictionDomain` TYPES are
 * imported, never re-declared. The fold itself lives in the shipped dynamics
 * (`predictAll` -> `applyEvidenceToPrior` -> `foldOutcomesIntoPosterior`); cognize
 * reaches it only by passing these observations to `predictAll`.
 *
 * Score integrity: the `(action_kind, divergence.kind)` mapping is intrinsic to
 * the outcome shape, never to any commercial signal. Nothing here references a
 * nonprofit's plan, tier, payment, or partnership.
 *
 * Consumes the world-model TYPES via relative import (same Deno runtime). No
 * cross-runtime import. No `any`. No em dashes.
 */

import { outcomeFeedbackToObservations } from '../../world-model/dynamics/outcomes.ts';
import type {
  OutcomeMappingOptions,
  OutcomeObservation,
} from '../../world-model/dynamics/outcomes.ts';
import type { PredictionDomain } from '../../world-model/dynamics/priors.ts';
import type { DivergenceKind, PhilPredictionFeedback } from '../../philOutcome/mod.ts';

// ─── Re-exported world-model types (single source; no re-declaration) ─────────

export type { OutcomeObservation, PredictionDomain };

// ─── Caps (the single edit point) ─────────────────────────────────────────────

/** Bounds that keep the verified-outcome read bounded regardless of org size. */
export const OUTCOME_SOURCE_CAPS = {
  /** Bounded recency window of graded feedback rows (mirrors PERCEIVE_CAPS). */
  feedbackRows: 200,
  /** Bounded recency window of parent outcome rows read for `action_kind`. */
  parentRows: 200,
} as const;

// ─── The injectable outcome source (consumed by the cognize port) ─────────────

/**
 * The read-only verified-outcome source the cognize port optionally consumes.
 * `loadOutcomes` returns the org's graded outcomes as world-model
 * `OutcomeObservation[]` (or `[]` for a cold org / any read error). Declared
 * here (the spine-exportable file) so the real `createOutcomeSourcePort` in
 * `phil/lib/` and the test fakes both implement one interface.
 */
export interface CognizeOutcomeSource {
  loadOutcomes(nonprofitId: string): Promise<OutcomeObservation[]>;
}

// ─── The closed prior-mapping table (the one genuinely new design decision) ───

/**
 * One entry in the closed mapping table: which `(action_kind, divergence.kind)`
 * pair validates which world-model prior. A feedback row resolves to a prior ONLY
 * by an exact match here; an unmatched pair is skipped (never guessed), because
 * the stored row does not carry a prior id and we never fabricate one. The
 * `priorId` MUST be a real id from `priors.ts` and the `domain` MUST be that
 * prior's domain (both asserted by the test against `getPriorById`).
 */
export interface OutcomePriorMapEntry {
  /** `phil_action_outcomes.action_kind` (the parent row's kind). */
  actionKind: string;
  /** The graded row's `divergence.kind`. */
  divergenceKind: DivergenceKind;
  /** A real prior id from the sector catalog (asserted real in tests). */
  priorId: string;
  /** That prior's prediction domain. */
  domain: PredictionDomain;
}

/**
 * The closed `(action_kind, divergence.kind) -> { priorId, domain }` table.
 *
 * The SINGLE edit point for which stored outcome validates which prior. Only
 * NUMERIC divergence kinds (`rate` / `count` / `amount`) are mapped, because the
 * shipped adapter folds only numeric outcomes (a `categorical` row is dropped by
 * the adapter regardless). Each pair binds a stored outcome to exactly one real
 * sector prior whose domain matches; a forward-compatible new `action_kind` (or a
 * new divergence shape) is SKIPPED until an entry is added here, so it can never
 * silently corrupt an unrelated prior. The action-kind labels follow the
 * documented near-closed `OutcomeActionKind` set (`grant_outcome`,
 * `program_update`, `campaign_result`) plus a forward-compatible `donor_update`
 * for the donor domain; `action_kind` is an open alias, and the map is additive.
 */
export const OUTCOME_PRIOR_MAP: readonly OutcomePriorMapEntry[] = Object.freeze([
  // Grant outcomes: a realized award rate validates the grant award probability.
  {
    actionKind: 'grant_outcome',
    divergenceKind: 'rate',
    priorId: 'grant_award_rate_general',
    domain: 'grant_outcomes',
  },
  // Donor behavior: a realized retention rate validates donor retention; a realized
  // gift amount validates the gift-amount growth (log-normal) prior.
  {
    actionKind: 'donor_update',
    divergenceKind: 'rate',
    priorId: 'donor_retention_rate',
    domain: 'donor_behavior',
  },
  {
    actionKind: 'donor_update',
    divergenceKind: 'amount',
    priorId: 'donor_gift_amount_growth',
    domain: 'donor_behavior',
  },
  // Campaign performance: a realized goal-achievement rate validates the campaign
  // goal-achievement prior.
  {
    actionKind: 'campaign_result',
    divergenceKind: 'rate',
    priorId: 'campaign_goal_achievement',
    domain: 'campaign_performance',
  },
  // Program trajectory: a realized continuation count validates the continuation
  // rate; a realized budget amount validates the budget growth (log-normal) prior.
  {
    actionKind: 'program_update',
    divergenceKind: 'count',
    priorId: 'program_continuation_rate',
    domain: 'program_trajectory',
  },
  {
    actionKind: 'program_update',
    divergenceKind: 'amount',
    priorId: 'program_growth_rate',
    domain: 'program_trajectory',
  },
]);

// ─── Pure resolution + mapping ────────────────────────────────────────────────

/** A stable key for one `(action_kind, divergence.kind)` pair. Pure. */
function mapKey(actionKind: string, divergenceKind: DivergenceKind): string {
  return `${actionKind}::${divergenceKind}`;
}

/**
 * The prior-map index, built once from the closed table. Maps a
 * `(action_kind, divergence.kind)` key to its `{ priorId, domain }`. Pure.
 */
const PRIOR_MAP_INDEX: ReadonlyMap<string, OutcomePriorMapEntry> = (() => {
  const index = new Map<string, OutcomePriorMapEntry>();
  for (const entry of OUTCOME_PRIOR_MAP) {
    index.set(mapKey(entry.actionKind, entry.divergenceKind), entry);
  }
  return index;
})();

/**
 * Resolve the world-model prior a single feedback row validates, or `null` when
 * the row has no resolvable parent `action_kind` or its
 * `(action_kind, divergence.kind)` pair is not in the closed table. Pure; the
 * conservative default is to SKIP (return null), never to guess a prior.
 */
export function resolveOutcomePrior(
  row: PhilPredictionFeedback,
  parentByOutcomeId: ReadonlyMap<string, string>,
): OutcomePriorMapEntry | null {
  const outcomeId = typeof row.outcome_id === 'string' ? row.outcome_id : '';
  if (outcomeId.length === 0) return null;
  const actionKind = parentByOutcomeId.get(outcomeId);
  if (actionKind === undefined || actionKind.length === 0) return null;
  const divergenceKind = row.divergence?.kind;
  if (divergenceKind === undefined) return null;
  return PRIOR_MAP_INDEX.get(mapKey(actionKind, divergenceKind)) ?? null;
}

/**
 * Map a set of graded feedback rows to world-model `OutcomeObservation[]`.
 *
 * PURE. For each row it resolves the `{ priorId, domain }` from the closed table
 * (via the row's parent `action_kind` + its `divergence.kind`), GROUPS the rows
 * that resolve to the same prior, and calls the SHIPPED
 * `outcomeFeedbackToObservations` adapter once per group (so the verification
 * weighting and the never-invent-a-number guard are inherited verbatim; no
 * posterior math is added here). A row with no resolvable parent, or an unmapped
 * `(action_kind, divergence.kind)` pair, is SKIPPED. `priorId` + `domain` come
 * ONLY from the table, never from the row. Never throws.
 */
export function mapFeedbackRowsToObservations(
  rows: readonly PhilPredictionFeedback[],
  parentByOutcomeId: ReadonlyMap<string, string>,
): OutcomeObservation[] {
  // Group the rows by their resolved prior so the shipped adapter (which takes one
  // `{ priorId, domain }` for the whole batch) runs once per prior.
  const grouped = new Map<
    string,
    { opts: OutcomeMappingOptions; rows: PhilPredictionFeedback[] }
  >();
  for (const row of rows) {
    const resolved = resolveOutcomePrior(row, parentByOutcomeId);
    if (resolved === null) continue; // unresolvable / unmapped: skip, never guess.
    const key = `${resolved.priorId}::${resolved.domain}`;
    const bucket = grouped.get(key);
    if (bucket) {
      bucket.rows.push(row);
    } else {
      grouped.set(key, {
        opts: { priorId: resolved.priorId, domain: resolved.domain },
        rows: [row],
      });
    }
  }

  const observations: OutcomeObservation[] = [];
  for (const bucket of grouped.values()) {
    // The shipped adapter drops categorical / non-finite / out-of-range rows.
    for (const obs of outcomeFeedbackToObservations(bucket.rows, bucket.opts)) {
      observations.push(obs);
    }
  }
  return observations;
}
