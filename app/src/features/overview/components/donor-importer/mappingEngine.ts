/**
 * Proposes a column mapping, and says how sure it is and why.
 *
 * `autoMapHeaders` returns a bare `field -> header` record. That is enough to
 * prefill a form and not enough to review one: every binding looks equally
 * confident, so the org either trusts all of them or checks all thirty by hand.
 * In practice they trust all of them, which is how a file lands with the wrong
 * column in Amount.
 *
 * This scores each candidate binding on two independent kinds of evidence:
 *
 *   NAME   how well the header reads as that field (`autoMatch` fragments,
 *          exact beating word-boundary beating substring, longer fragments
 *          counting for more because they are more specific)
 *   VALUE  whether the column's contents agree with what the field must hold
 *          (see columnShapes.ts)
 *
 * Together they buy three things a header-only match cannot:
 *
 *   1. A confidence per binding, so review effort goes where it is needed.
 *   2. A REFUSAL. A header reading "Gift Date" over a column of email addresses
 *      is a contradiction, and proposing it because the name matched is how bad
 *      data gets written under a confident-looking form.
 *   3. A binding for a column whose name says nothing. "Ref" holding
 *      `ada@example.org` is an email column, and the header-only engine drops
 *      it silently along with everything else it cannot name.
 *
 * Unmapped columns are reported rather than discarded, because "we parsed 31
 * columns and kept 5" was invisible to the org until their data arrived thin.
 *
 * Pure. No network, no clock, no randomness.
 */

import { MAPPING_FIELDS, type MappingField } from './mappingFields';
import { familyOf, profileColumns, type ColumnProfile, type ShapeFamily } from './columnShapes';
import type { DonorImportMapping } from './types';

/** Below this a candidate is not proposed at all. */
const PROPOSE_FLOOR = 0.34;

/** At or above this a binding is presented as settled rather than as a question. */
export const CONFIDENT_AT = 0.8;

/**
 * What each field's values must look like. A field absent from this table
 * accepts anything, which is correct for free text such as a note or a campaign
 * name. `postal`, `money` and `identifier` share one family, so a numeric
 * expectation never contradicts another numeric column.
 */
const FIELD_FAMILIES: Record<string, readonly ShapeFamily[]> = {
  donor_email: ['email'],
  email_work: ['email'],
  email_alternate: ['email'],
  phone: ['phone'],
  address_zip: ['numeric', 'open'],
  amount: ['numeric'],
  deductible_amount: ['numeric'],
  created_at: ['date'],
  received_date: ['date'],
  deposit_date: ['date'],
  constituent_id: ['numeric', 'open'],
  source_gift_id: ['numeric', 'open'],
  check_number: ['numeric'],
};

/**
 * Fields distinctive enough to bind on value evidence alone, when no header
 * claimed them. Restricted on purpose: a dozen fields accept free text, so a
 * text column with an unrecognised header could be "assigned" to any of them
 * and the guess would be worthless.
 */
const VALUE_ONLY_FIELDS: Record<string, ShapeFamily> = {
  donor_email: 'email',
  // A second column of addresses (the parser names a repeated "Email" header
  // "Email_1") is another address for the same donors, not data to drop.
  email_alternate: 'email',
  phone: 'phone',
  amount: 'numeric',
};

export interface MappingBinding {
  field: string;
  label: string;
  header: string;
  /** 0..1. */
  confidence: number;
  /** One sentence naming the evidence, shown next to the binding. */
  reason: string;
  profile: ColumnProfile;
}

export interface MappingRefusal {
  field: string;
  label: string;
  header: string;
  reason: string;
}

export interface MappingProposal {
  /** Drop-in replacement for `autoMapHeaders`'s return value. */
  mapping: DonorImportMapping;
  bindings: MappingBinding[];
  /** Bindings below `CONFIDENT_AT`, in ascending confidence. */
  needsReview: MappingBinding[];
  /** Header matched a field but its values disagreed, so it was not bound. */
  refusals: MappingRefusal[];
  /** Columns carrying data that nothing claimed. */
  unmappedHeaders: ColumnProfile[];
  /** Required fields nothing could be bound to. */
  missingRequired: MappingField[];
}

function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

/**
 * How strongly a header reads as this field, 0..1.
 *
 * Specificity is folded in so that "work email" beats "email" on a header
 * reading "Work Email". The header-only engine got this right by sorting
 * fragments globally by length; doing it as a score keeps that property and
 * survives being combined with value evidence.
 */
function nameScore(header: string, field: MappingField): { score: number; fragment: string } {
  const normalized = normalize(header);
  let best = { score: 0, fragment: '' };

  for (const fragment of field.autoMatch ?? []) {
    const specificity = Math.min(1, fragment.length / 14);
    let positional = 0;
    if (normalized === fragment) positional = 1;
    else if (
      new RegExp(`\\b${fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(normalized)
    )
      positional = 0.86;
    else if (normalized.includes(fragment)) positional = 0.7;

    if (positional === 0) continue;
    // An exact header match is decisive regardless of how short the word is.
    const score = positional === 1 ? 1 : positional * (0.65 + 0.35 * specificity);
    if (score > best.score) best = { score, fragment };
  }
  return best;
}

type Agreement = 'agrees' | 'neutral' | 'contradicts';

function valueAgreement(field: MappingField, profile: ColumnProfile): Agreement {
  const expected = FIELD_FAMILIES[field.key];
  if (!expected) return 'neutral';
  if (profile.shape === 'empty') return 'neutral';
  const actual = familyOf(profile.shape);
  if (expected.includes(actual)) return 'agrees';
  // 'open' is what free text profiles to; it is weak disagreement, not proof of
  // a wrong column, because a sparse or messy real column lands there too.
  if (actual === 'open') return 'neutral';
  return 'contradicts';
}

interface Candidate {
  field: MappingField;
  profile: ColumnProfile;
  confidence: number;
  reason: string;
  contradicted: boolean;
}

function scoreCandidate(field: MappingField, profile: ColumnProfile): Candidate | null {
  const { score: name, fragment } = nameScore(profile.header, field);
  const agreement = valueAgreement(field, profile);

  if (agreement === 'contradicts') {
    if (name === 0) return null;
    return {
      field,
      profile,
      confidence: 0,
      contradicted: true,
      reason: `The header reads like ${field.label}, but the column holds ${profile.shape} values.`,
    };
  }

  if (name > 0) {
    const confidence =
      agreement === 'agrees' ? Math.min(1, name * 0.75 + 0.25) : Math.min(1, name * 0.9);
    const reason =
      agreement === 'agrees'
        ? `Header matches "${fragment}" and the column holds ${profile.shape} values.`
        : `Header matches "${fragment}".`;
    return { field, profile, confidence, reason, contradicted: false };
  }

  const valueOnly = VALUE_ONLY_FIELDS[field.key];
  if (valueOnly && familyOf(profile.shape) === valueOnly && profile.fillRate >= 0.5) {
    return {
      field,
      profile,
      confidence: 0.45,
      contradicted: false,
      reason: `The header does not say, but the column holds ${profile.shape} values.`,
    };
  }

  return null;
}

/**
 * Greedy one-to-one assignment over every (field, column) pair, best score
 * first. Greedy is right here because the scores are calibrated rather than
 * arbitrary: the highest-scoring pair in the whole matrix is the one we are
 * surest about, and taking it first is what stops a short fragment stealing a
 * column from the specific field that named it.
 */
export function proposeMapping(
  headers: readonly string[],
  rows: readonly Record<string, unknown>[],
): MappingProposal {
  const profiles = profileColumns(headers, rows);

  const candidates: Candidate[] = [];
  const refusals: MappingRefusal[] = [];
  for (const field of MAPPING_FIELDS) {
    for (const profile of profiles) {
      const candidate = scoreCandidate(field, profile);
      if (!candidate) continue;
      if (candidate.contradicted) {
        refusals.push({
          field: field.key,
          label: field.label,
          header: profile.header,
          reason: candidate.reason,
        });
        continue;
      }
      if (candidate.confidence >= PROPOSE_FLOOR) candidates.push(candidate);
    }
  }

  candidates.sort((a, b) => b.confidence - a.confidence);

  const mapping: Record<string, string> = {};
  const bindings: MappingBinding[] = [];
  const takenHeaders = new Set<string>();

  for (const candidate of candidates) {
    if (mapping[candidate.field.key]) continue;
    if (takenHeaders.has(candidate.profile.header)) continue;
    mapping[candidate.field.key] = candidate.profile.header;
    takenHeaders.add(candidate.profile.header);
    bindings.push({
      field: candidate.field.key,
      label: candidate.field.label,
      header: candidate.profile.header,
      confidence: Number(candidate.confidence.toFixed(2)),
      reason: candidate.reason,
      profile: candidate.profile,
    });
  }

  return {
    mapping: mapping as DonorImportMapping,
    bindings,
    needsReview: bindings
      .filter((b) => b.confidence < CONFIDENT_AT)
      .sort((a, b) => a.confidence - b.confidence),
    refusals: refusals.filter((r) => !mapping[r.field]),
    unmappedHeaders: profiles.filter((p) => !takenHeaders.has(p.header) && p.shape !== 'empty'),
    missingRequired: MAPPING_FIELDS.filter((f) => f.required && !mapping[f.key]),
  };
}

/**
 * The same description for a mapping a HUMAN edited.
 *
 * The review step has to describe what is bound right now, not what was
 * proposed on upload. If it reported the proposal, then changing a column in
 * the form and continuing would show the org a preview of a mapping they had
 * already rejected, which is worse than no preview: it is a confident wrong
 * answer. So confidence, unmapped columns and missing required fields are all
 * recomputed against the mapping actually in the form.
 *
 * A binding a person made deliberately is reported at full confidence with no
 * contradiction check. They can see the column; refusing their choice on the
 * strength of a regex would be the tool overruling the only party who knows
 * what is in the file.
 */
export function describeMapping(
  mapping: DonorImportMapping,
  headers: readonly string[],
  rows: readonly Record<string, unknown>[],
  proposed?: MappingProposal,
): MappingProposal {
  const profiles = profileColumns(headers, rows);
  const byHeader = new Map(profiles.map((p) => [p.header, p]));
  const proposedByField = new Map((proposed?.bindings ?? []).map((b) => [b.field, b]));

  const bindings: MappingBinding[] = [];
  const takenHeaders = new Set<string>();

  for (const field of MAPPING_FIELDS) {
    const header = mapping[field.key as keyof DonorImportMapping];
    const profile = header ? byHeader.get(header) : undefined;
    if (!header || !profile) continue;
    takenHeaders.add(header);

    // Unchanged from what the engine proposed, so its evidence still holds.
    const asProposed = proposedByField.get(field.key);
    if (asProposed && asProposed.header === header) {
      bindings.push(asProposed);
      continue;
    }
    bindings.push({
      field: field.key,
      label: field.label,
      header,
      confidence: 1,
      reason: 'You chose this column.',
      profile,
    });
  }

  return {
    mapping,
    bindings,
    needsReview: bindings
      .filter((b) => b.confidence < CONFIDENT_AT)
      .sort((a, b) => a.confidence - b.confidence),
    refusals: (proposed?.refusals ?? []).filter(
      (r) => !mapping[r.field as keyof DonorImportMapping],
    ),
    unmappedHeaders: profiles.filter((p) => !takenHeaders.has(p.header) && p.shape !== 'empty'),
    missingRequired: MAPPING_FIELDS.filter(
      (f) => f.required && !mapping[f.key as keyof DonorImportMapping],
    ),
  };
}
