/**
 * The sample-as-total guard (RV5, ledger PQ11).
 *
 * A row citation (`[donation:<id>]`) proves the row was fetched. It never
 * proved the sentence: claimGrounding.ts checks figures only for kinds whose
 * snippet is the evidence, and a row snippet is a label, so "We have received
 * $2,625 in donations [donation:d1]" was admitted when $2,625 was the model's
 * own sum of a 10-gift sample. That is the parity failure this closes.
 *
 * THE RULE. When any citation on a sentence comes from a read whose coverage
 * says it is partial (readCoverage.ts), every figure the sentence states must
 * match a value on a row that read returned (or in a cited aggregate). A figure
 * that matches none of them is a sum, count or estimate drawn from a sample, and the
 * sentence drops with reason `sample_as_total`. "Jane gave $5,000 on
 * 2026-03-03 [donation:d1]" survives because $5,000 and 2026 are on d1.
 *
 * Deterministic, not a prompt rule: a model can ignore the payload note, it
 * cannot get a sampled total past this. Domain fact (a sample does not license
 * a total), so it is not a shim. Pure; never throws; no `any`, no em dashes.
 */

import { citationKey } from '../skills/assist.io.ts';
import { unsupportedFigures } from './claimGrounding.ts';
import type { RetrievedSource } from './types.ts';

/** What admission knows about one citation key. */
export interface CitedEvidence {
  /** True when any read that minted this key returned a partial list. */
  readonly sampled: boolean;
  /** Every value this key licenses: snippets plus the cited rows' own values. */
  readonly evidence: string;
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/** One scalar as evidence text; an ISO date also yields its year, month and day. */
function scalarText(value: unknown): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value !== 'string') return '';
  const date = ISO_DATE_RE.exec(value);
  return date ? `${value} ${date[1]} ${Number(date[2])} ${Number(date[3])}` : value;
}

/**
 * The values one payload row licenses, as space-separated text: its top-level
 * numbers and strings (dates split into parts) plus one level of nested child
 * object arrays (such as budget lineItems or application milestones).
 */
export function rowEvidence(row: Readonly<Record<string, unknown>>): string {
  const parts: string[] = [];
  for (const val of Object.values(row)) {
    const top = scalarText(val);
    if (top.length > 0) {
      parts.push(top);
      continue;
    }
    if (Array.isArray(val)) {
      for (const item of val) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          for (const nested of Object.values(item as Record<string, unknown>)) {
            const nestedText = scalarText(nested);
            if (nestedText.length > 0) parts.push(nestedText);
          }
        } else {
          const itemText = scalarText(item);
          if (itemText.length > 0) parts.push(itemText);
        }
      }
    }
  }
  return parts.join(' ');
}

/**
 * Index the turn's sources by citation key: sampled or not, and what each
 * licenses. A sampled key licenses every row value its read returned, not only
 * its own, because a list cited once at its end (block attribution) checks each
 * item against that one closing marker. Any single row's value still passes; a
 * sum or count of the rows still matches none of them.
 */
export function indexCitedEvidence(
  retrieved: readonly RetrievedSource[],
): Map<string, CitedEvidence> {
  const readRows = new Map<string, string>();
  for (const source of retrieved) {
    if (source.coverage && source.evidence) {
      readRows.set(source.label, `${readRows.get(source.label) ?? ''}\n${source.evidence}`);
    }
  }
  const out = new Map<string, CitedEvidence>();
  for (const source of retrieved) {
    if (source.citation === null) continue;
    const key = citationKey(source.citation);
    const prior = out.get(key);
    const sampled = source.coverage ? source.coverage.isSample || !source.coverage.complete : false;
    const parts = [prior?.evidence ?? '', source.snippet, source.evidence ?? ''];
    if (sampled) parts.push(readRows.get(source.label) ?? '');
    out.set(key, { sampled: (prior?.sampled ?? false) || sampled, evidence: parts.join('\n') });
  }
  return out;
}

/**
 * True when `claim` (markers already stripped) states a figure no cited row or
 * aggregate supports while at least one of its citations came from a partial
 * read. False when nothing cited is sampled, so complete reads are unaffected.
 */
export function isSampleAsTotal(
  claim: string,
  keys: readonly string[],
  index: ReadonlyMap<string, CitedEvidence>,
): boolean {
  const cited = keys.map((key) => index.get(key)).filter((e): e is CitedEvidence => !!e);
  if (!cited.some((e) => e.sampled)) return false;
  return unsupportedFigures(claim, cited.map((e) => e.evidence).join('\n')).length > 0;
}
