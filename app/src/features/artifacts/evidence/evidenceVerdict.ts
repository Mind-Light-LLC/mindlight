/**
 * @module features/artifacts/evidence/evidenceVerdict
 *
 * What a citation is actually worth right now, combining the two axes that can
 * independently go wrong.
 *
 * THE HOLE THIS CLOSES.
 *
 * The mark seals a hash of the TEXT it covers, which catches a person editing a
 * cited sentence. It does not catch the other direction: somebody corrects an
 * outcome from 412 to 407 in the workspace, the document still reads 412, the
 * text hash still matches, and the citation reports intact while quoting a
 * number the evidence no longer holds. Text integrity and evidence integrity
 * are different failures and only one of them was covered.
 *
 * So a citation may also carry `v`, a hash of the evidence VALUE at sealing
 * time. Two hashes, two axes, four distinguishable outcomes plus two honest
 * "cannot say" states.
 *
 * WHY `unsealed` IS NOT `traceable`. A citation attached before `v` existed
 * carries no value hash, so evidence drift is unknowable for it. Reporting that
 * as traceable would be the exact false-green this module exists to prevent, so
 * it gets its own state and the UI must not colour it as verified.
 *
 * Pure. No I/O.
 */

import { hashCitedText, type CitationAttrs } from '../citations/citationMarks';
import type { EvidenceRecord } from '@api';

/** What a citation resolves to once both axes are checked. */
export type CitationVerdict =
  /** Text unchanged AND the cited value still matches the evidence. */
  | 'traceable'
  /** The covered text was edited after the citation was attached. */
  | 'edited'
  /** Text unchanged, but the evidence row's value has moved since. */
  | 'evidence-changed'
  /** The ref does not resolve in this workspace: deleted, or never existed. */
  | 'unresolved'
  /** Sealed before value hashing existed, so drift cannot be judged. */
  | 'unsealed';

/** A citation's two-axis assessment. */
export interface CitationAssessment {
  ref: string;
  verdict: CitationVerdict;
  /** True when the covered text still hashes to `h`. Always knowable. */
  textIntact: boolean;
  /**
   * True/false when `v` is present and the ref resolved; null when the answer
   * is genuinely unknown. Never defaulted to true.
   */
  evidenceIntact: boolean | null;
}

/** A citation mark that may additionally carry a sealed evidence value. */
export interface SealedCitationAttrs extends CitationAttrs {
  /** Hash of the evidence value when the citation was attached. Optional. */
  v?: string | null;
}

/**
 * Canonical string for an evidence value, so the same number hashes the same
 * way whichever query produced it.
 *
 * Numerics arrive from PostgREST as either a number or a string depending on
 * precision, and `412` must not read as different from `"412.00"`. Normalizing
 * through `Number` and back collapses both to one form. A non-numeric value
 * falls back to trimmed text.
 */
export function canonicalEvidenceValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return '';
    const asNumber = Number(trimmed);
    return Number.isFinite(asNumber) ? String(asNumber) : trimmed;
  }
  if (typeof value === 'boolean') return String(value);
  return '';
}

/** Hash an evidence value for sealing or comparison. */
export function hashEvidenceValue(value: unknown): string {
  return hashCitedText(canonicalEvidenceValue(value));
}

/**
 * Assess one citation.
 *
 * ORDER MATTERS, and it is the product decision in this file. An unresolved ref
 * outranks everything: a citation pointing at nothing cannot be "edited", it is
 * simply not evidence. Then text editing, because a person changing the words
 * is the thing they most need told about and it makes the value comparison
 * meaningless anyway. Only then evidence drift.
 */
export function assessCitation(
  attrs: SealedCitationAttrs,
  coveredText: string,
  record: EvidenceRecord | null,
): CitationAssessment {
  const textIntact = hashCitedText(coveredText) === attrs.h;

  if (!record || record.status !== 'resolved') {
    return { ref: attrs.ref, verdict: 'unresolved', textIntact, evidenceIntact: null };
  }
  if (!textIntact) {
    return { ref: attrs.ref, verdict: 'edited', textIntact: false, evidenceIntact: null };
  }
  if (!attrs.v) {
    return { ref: attrs.ref, verdict: 'unsealed', textIntact: true, evidenceIntact: null };
  }

  const evidenceIntact = hashEvidenceValue(record.value) === attrs.v;
  return {
    ref: attrs.ref,
    verdict: evidenceIntact ? 'traceable' : 'evidence-changed',
    textIntact: true,
    evidenceIntact,
  };
}

/** Counts per verdict, for a document summary. */
export type VerdictCounts = Record<CitationVerdict, number>;

/** Zeroed counts. Exported so a caller can render before anything resolves. */
export function emptyVerdictCounts(): VerdictCounts {
  return { traceable: 0, edited: 0, 'evidence-changed': 0, unresolved: 0, unsealed: 0 };
}

/** Tally assessments by verdict. */
export function tallyVerdicts(assessments: readonly CitationAssessment[]): VerdictCounts {
  const counts = emptyVerdictCounts();
  for (const assessment of assessments) counts[assessment.verdict] += 1;
  return counts;
}

/**
 * The only verdict a document may present as backed by evidence.
 *
 * A single predicate rather than a check each caller writes, so "what counts as
 * traceable" cannot quietly widen in one surface and not another.
 */
export function isBacked(verdict: CitationVerdict): boolean {
  return verdict === 'traceable';
}
