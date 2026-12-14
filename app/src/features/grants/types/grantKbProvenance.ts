/**
 * grantKbProvenance — typed contract for the Wave 4 "data flywheel".
 *
 * When a writer approves a Phil-drafted grant section, the approved text plus
 * its cited sources are captured back into `nonprofit_knowledge_base` with
 * provenance. These interfaces type that provenance payload (stored in the
 * `metadata` jsonb column) and the captured KB row shape. No `any`.
 *
 * Score-integrity note: a captured answer is a PRIVATE operational store for
 * the org's own grant writing. It MUST NOT influence the nonprofit's
 * Verification Score or any trust/rank/search-order signal — captured rows are
 * always written with `is_verified: false`.
 */

/** One piece of evidence Phil cited when drafting the approved section. */
export interface CitedEvidence {
  label: string;
  source_type: string;
  source_id?: string;
  snippet?: string;
}

export const GRANT_ANSWER_SOURCE_TYPE = 'grant_answer' as const;

/** Why a captured answer is not current. */
export type AnswerSupersedeKind = 'superseded' | 'abandoned';

/**
 * Current retrieval: a row with no superseded_at is current.
 *
 * A missing field (web code running before the column exists) is also current,
 * so the Past Answers rail does not go empty across the deploy-order window.
 */
export function isCurrentKnowledgeRow(row: { superseded_at?: string | null }): boolean {
  const value = row.superseded_at;
  return value == null || value === '';
}
