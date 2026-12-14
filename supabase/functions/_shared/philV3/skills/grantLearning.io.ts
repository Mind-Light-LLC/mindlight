/**
 * Phil grant "learn-read-back" typed io + pure helpers (Edge / Deno runtime).
 *
 * The READ half of the grants continual loop. The record side already WRITES
 * whether a Phil-drafted grant won: `phil_action_outcomes` (action_kind
 * 'grant_outcome') plus the verification-weighted `phil_prediction_feedback`. This
 * module turns those recorded rows into a SHORT, NON-CITABLE strategy signal that
 * two skills read back:
 *   - grant_draft injects it as advisory strategy context (shapes emphasis only),
 *   - grant_search re-ranks matches by the org's historical win pattern.
 *
 * EVIDENCE CONTRACT (the load-bearing rule of this file). The strategy note is
 * STRATEGY CONTEXT, NOT a citable fact. `renderGrantStrategyNote` wraps it in an
 * explicit NOT-a-source, advisory-only guardrail (mirroring `renderGuidanceBlock`
 * for methodology / voice) so the cite-or-strip loop can NEVER treat it as a
 * source that licenses a citation, and every line is phrased advisorily
 * ("consider ...") never factually ("this org served X"). It introduces no claim
 * into the drafted answer text; grounding still comes only from the real source
 * pack.
 *
 * NO PII: counts, rates, and funder-name categories only. Funder names are public
 * grantmaking entities, never donor / person PII.
 *
 * PURE. No I/O, no DB, no provider, no `any`. No cross-runtime import. No em dashes.
 */

// ─── Feature flag (DEFAULT OFF) ──────────────────────────────────────────────

/**
 * The grant learn-read-back flag. A server-side routing flag, NOT a secret, never
 * `VITE_`-prefixed. DEFAULT OFF: unset / empty / unrecognized keeps behavior
 * byte-identical to before this slice (the learning read is skipped entirely).
 * ONLY an explicit enable value (`1` / `true`, trimmed, case-insensitive) turns
 * the two reads on.
 */
export const GRANT_LEARNING_FLAG = 'PHIL_GRANT_LEARNING_ENABLED' as const;

/** Env reader seam (tests inject a fake). Mirrors the other Phil flag readers. */
export type GrantLearningEnvGetter = (key: string) => string | undefined;

/**
 * Whether the grant learn-read-back is enabled. DEFAULT OFF (opt-in), the inverse
 * of the aware-loop kill switches: only an explicit `1` / `true` enables it, so a
 * missing or garbage value is always the safe, unchanged path.
 */
export function isGrantLearningEnabled(env: GrantLearningEnvGetter): boolean {
  const raw = env(GRANT_LEARNING_FLAG)?.trim().toLowerCase();
  return raw === '1' || raw === 'true';
}

// ─── Caps + weighting floor (the single edit point) ──────────────────────────

/** Bounds on the learning reads so the per-turn cost stays fixed. */
export const GRANT_LEARNING_CAPS = {
  /** Top K graded grant-outcome rows by recency. */
  outcomeRows: 200,
  /** Max funder names surfaced in the strategy note (kept short + non-PII-adjacent). */
  noteFunders: 3,
} as const;

/**
 * Minimum verification-weighted `learning_weight` a graded outcome must carry to
 * count toward the signal. L0 self-attested outcomes weigh 0.05 (near-zero, by
 * `grader.ts` LEARNING_WEIGHT_BY_LEVEL) and are dropped here so the strategy never
 * compounds self-attested noise; grant-award corroboration is always L2 (0.6), so
 * a real decision always clears this floor.
 */
export const MIN_LEARNING_WEIGHT = 0.3;

// ─── Types ───────────────────────────────────────────────────────────────────

/** The two terminal grant verdicts the loop grades (rejected folds into declined). */
export type GrantDecisionVerdict = 'awarded' | 'declined';

/**
 * One graded grant-outcome row, already resolved by the port: the verdict, the
 * normalized funder key (null when the funder could not be resolved), and the
 * verification-weighted learning weight the floor is applied against.
 */
export interface GrantLearningInputRow {
  decision: GrantDecisionVerdict;
  funderKey: string | null;
  learningWeight: number;
}

/** One funder's win / loss tally, plus the derived net (awarded minus declined). */
export interface FunderWinPattern {
  funderKey: string;
  awarded: number;
  declined: number;
  net: number;
}

/**
 * The summarized, PII-free learning signal the two skills consume. Counts + rates
 * + funder categories only. `overestimateRate` is the fraction of graded decisions
 * that were declined (Phil always predicts a win at draft time, so a decline is an
 * over-estimate of fit). Null when there is nothing graded.
 */
export interface GrantLearningSummary {
  awardedCount: number;
  declinedCount: number;
  totalCount: number;
  overestimateRate: number | null;
  /** Funders sorted by net win, strongest first. Both positive and negative nets. */
  funderPatterns: readonly FunderWinPattern[];
}

/** The empty signal (a cold org, a read error, or the flag OFF). A safe no-op. */
export const EMPTY_GRANT_LEARNING_SUMMARY: GrantLearningSummary = Object.freeze({
  awardedCount: 0,
  declinedCount: 0,
  totalCount: 0,
  overestimateRate: null,
  funderPatterns: [],
});

// ─── Pure helpers ─────────────────────────────────────────────────────────────

/**
 * Normalize a funder display name to a stable comparison key (trim + lower-case +
 * collapse whitespace). Returns null for a blank / missing name. Both the recorded
 * outcomes and the live match rows resolve their funder from the SAME
 * `grant_opportunities.funder_name` column, so this key matches across the two.
 */
export function normalizeFunderKey(name: string | null | undefined): string | null {
  if (typeof name !== 'string') return null;
  const key = name.trim().toLowerCase().replace(/\s+/g, ' ');
  return key.length > 0 ? key : null;
}

/** Coerce an untyped JSONB `decision` value to a verdict, or null when unusable. */
export function coerceVerdict(value: unknown): GrantDecisionVerdict | null {
  if (typeof value !== 'string') return null;
  const v = value.trim().toLowerCase();
  if (v === 'awarded') return 'awarded';
  if (v === 'declined' || v === 'rejected') return 'declined';
  return null;
}

/**
 * Summarize graded outcome rows into the PII-free signal. Rows below
 * `MIN_LEARNING_WEIGHT` are dropped (self-attested noise). Funder tallies only
 * count rows whose funder resolved. Pure; never throws.
 */
export function summarizeGrantLearning(
  rows: readonly GrantLearningInputRow[],
): GrantLearningSummary {
  const kept = rows.filter(
    (r) => Number.isFinite(r.learningWeight) && r.learningWeight >= MIN_LEARNING_WEIGHT,
  );
  if (kept.length === 0) return EMPTY_GRANT_LEARNING_SUMMARY;

  let awardedCount = 0;
  let declinedCount = 0;
  const byFunder = new Map<string, { awarded: number; declined: number }>();
  for (const row of kept) {
    if (row.decision === 'awarded') awardedCount += 1;
    else declinedCount += 1;
    if (row.funderKey) {
      const tally = byFunder.get(row.funderKey) ?? { awarded: 0, declined: 0 };
      if (row.decision === 'awarded') tally.awarded += 1;
      else tally.declined += 1;
      byFunder.set(row.funderKey, tally);
    }
  }

  const totalCount = awardedCount + declinedCount;
  const funderPatterns: FunderWinPattern[] = [...byFunder.entries()]
    .map(([funderKey, t]) => ({
      funderKey,
      awarded: t.awarded,
      declined: t.declined,
      net: t.awarded - t.declined,
    }))
    // Strongest net first; ties broken by more awards, then alphabetically for
    // determinism (no reliance on Map insertion order for the surfaced list).
    .sort(
      (a, b) => b.net - a.net || b.awarded - a.awarded || a.funderKey.localeCompare(b.funderKey),
    );

  return {
    awardedCount,
    declinedCount,
    totalCount,
    overestimateRate: totalCount > 0 ? declinedCount / totalCount : null,
    funderPatterns,
  };
}

/** True when the summary carries no usable signal (nothing graded). */
export function isEmptyGrantLearning(summary: GrantLearningSummary): boolean {
  return summary.totalCount === 0;
}

/** The funder pattern for one funder key, or null when the org has none on record. */
export function funderPatternFor(
  summary: GrantLearningSummary,
  funderKey: string | null,
): FunderWinPattern | null {
  if (!funderKey) return null;
  return summary.funderPatterns.find((p) => p.funderKey === funderKey) ?? null;
}

/**
 * The learning RANK TIER for a funder: +1 (net-positive history, promote), -1
 * (net-negative history, demote), 0 (no record or even). This is the SECONDARY
 * ordering signal grant_search applies AFTER embedding similarity; it never
 * changes the displayed similarity score, only the order within its tier.
 */
export function learningRankTier(
  summary: GrantLearningSummary,
  funderKey: string | null,
): -1 | 0 | 1 {
  const pattern = funderPatternFor(summary, funderKey);
  if (!pattern) return 0;
  if (pattern.net > 0) return 1;
  if (pattern.net < 0) return -1;
  return 0;
}

/**
 * The honest, non-fabricating annotation appended to a fit rationale, reflecting
 * the org's prior record with this funder. Returns '' when there is nothing to
 * say (no record), so the base rationale is unchanged. Never asserts a fit; it
 * only reports the historical count as a separate clause.
 */
export function learningRationaleClause(
  summary: GrantLearningSummary,
  funderKey: string | null,
): string {
  const pattern = funderPatternFor(summary, funderKey);
  if (!pattern) return '';
  if (pattern.awarded > 0 && pattern.declined === 0) {
    return `you have ${pattern.awarded} prior award(s) with this funder`;
  }
  if (pattern.awarded > 0 && pattern.declined > 0) {
    return `you have ${pattern.awarded} prior award(s) and ${pattern.declined} decline(s) with this funder`;
  }
  if (pattern.declined > 0) {
    return `you have ${pattern.declined} prior decline(s) with this funder`;
  }
  return '';
}

/**
 * Render the grant STRATEGY NOTE injected into the draft prompt. It is wrapped in
 * an explicit NON-CITABLE, advisory-only guardrail (mirroring the STRUCTURE AND
 * WORDING GUIDANCE block) so the cite-or-strip loop can never turn it into a
 * source, and every line is advisory ("consider ...") never factual. Returns ''
 * when there is nothing graded, so a cold org's prompt is byte-identical. Pure;
 * never throws.
 */
export function renderGrantStrategyNote(summary: GrantLearningSummary): string {
  if (isEmptyGrantLearning(summary)) return '';
  const lines: string[] = [];
  lines.push(
    'GRANT STRATEGY CONTEXT (NOT a source, NOT citable, advisory only): never cite ' +
      'this, never state any of it as a fact in the answer, and it does NOT satisfy ' +
      'the citation requirement for any sentence. Use it ONLY to shape emphasis and ' +
      'tone. Every factual claim in your answer must still be grounded in the SOURCE PACK.',
  );
  lines.push(
    `On record for this organization: ${summary.awardedCount} awarded and ` +
      `${summary.declinedCount} declined across ${summary.totalCount} graded grant decision(s).`,
  );
  const strong = summary.funderPatterns
    .filter((p) => p.net > 0)
    .slice(0, GRANT_LEARNING_CAPS.noteFunders);
  if (strong.length > 0) {
    const names = strong.map((p) => p.funderKey).join('; ');
    lines.push(
      `Historically stronger with funders like: ${names}. Consider emphasizing alignment ` +
        'where this opportunity resembles those funders, without overstating fit.',
    );
  }
  if (summary.overestimateRate !== null && summary.overestimateRate > 0) {
    const pct = Math.round(summary.overestimateRate * 100);
    lines.push(
      `Prior drafts predicted a win on every submission, but ${pct}% were declined. ` +
        'Consider a measured, evidence-first tone and avoid overstating certainty of fit.',
    );
  }
  return lines.join('\n');
}
