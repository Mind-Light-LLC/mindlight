/**
 * Phil card framework typed io + pure validators (Edge / Deno runtime).
 *
 * The pure, side-effect-free surface of the native Phil card system. Per the
 * `<x>.io.ts` pattern this module has NO I/O, NO provider, NO DB, NO `any`. It
 * owns:
 *   - the caps object `CARD_CAPS` (the single edit point for every count + string
 *     bound, mirroring `STRATEGIZE_CAPS` / `ASSIST_CAPS` / `SOURCE_PACK_CAPS`),
 *   - the pure validators the card-builder runs over a candidate card:
 *     `cardAssertsFactualClaim` (does this card make a factual claim about the org,
 *     so it needs >= 1 citation), `boundCard` (clamp every count + length to
 *     CARD_CAPS, never emit unbounded), and `validateCard` (the structural + caps +
 *     cite-or-strip discipline; returns a bounded card or `null` to drop it).
 *
 * The `PhilCard` / `PhilCardField` TYPES live in `envelope.ts` (inside the
 * byte-for-shape mirror region, because `PhilArtifacts.cards` references them and
 * the drift guard compares that region across runtimes); this module RE-EXPORTS
 * them so the public card surface still reads from here, and the cite-or-strip
 * discipline is the same `isPhilCitation` shape gate the validator uses.
 *
 * Consumes the spine only via sibling modules. No cross-runtime
 * import. No `any`. No em dashes.
 */

import { isPhilCitation, type PhilCitation } from './citation.ts';
import type { PhilCard, PhilCardField } from './envelope.ts';
import type { TaskActionV1 } from '../lam/lamTaskActionTypes.ts';

// Re-export the card types so the public surface reads from cards.io.ts even
// though the canonical declarations live in the mirrored envelope region.
export type { PhilCard, PhilCardField };

// WAVE4-COMPAT: remove in W4-C1
export type { PhilCard as PhilV3Card, PhilCardField as PhilV3CardField };

// ─── Caps (the single edit point) ────────────────────────────────────────────

/**
 * Bounds that keep a card (and a turn's card set) bounded regardless of provider
 * output. Over-cap counts are sliced and over-long strings are truncated by
 * `boundCard`; a card that cannot be made valid is dropped, never emitted
 * unbounded. Values mirror the existing skill caps' order of magnitude.
 */
export const CARD_CAPS = {
  /** Max cards emitted in one turn. */
  maxCards: 4,
  /** Max form fields on one card. */
  maxFields: 12,
  /** Max LAM actions on one card. */
  maxActions: 4,
  /** Max select options on one field. */
  maxOptions: 12,
  /** Max citations attached to one card. */
  maxCitations: 8,
  /** Bound on a card id. */
  idMax: 120,
  /** Bound on a card kind string. */
  kindMax: 60,
  /** Bound on a card title. */
  titleMax: 120,
  /** Bound on a card summary. */
  summaryMax: 600,
  /** Bound on a field key. */
  keyMax: 80,
  /** Bound on a field label. */
  labelMax: 80,
  /** Bound on a single select option string. */
  optionMax: 120,
  /** Bound on a single string field default value. */
  valueMax: 600,
} as const;

/** The closed set of field input types a `PhilCardField` may declare. */
export const CARD_FIELD_TYPES: readonly PhilCardField['type'][] = [
  'text',
  'textarea',
  'number',
  'date',
  'select',
  'checkbox',
] as const;

// ─── Pure string + value bounding ────────────────────────────────────────────

/** Bound a string to a max length without an ellipsis character. Pure. */
function boundText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/** True for a finite number. */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** True for a non-empty trimmed string. */
function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Bound a field default value to its kind-appropriate, length-bounded form. A
 * string is truncated; a finite number and a boolean pass through; anything else
 * (including a non-finite number) is dropped to `null`. Pure.
 */
function boundFieldValue(
  value: string | number | boolean | null | undefined,
): string | number | boolean | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value === 'string') return boundText(value, CARD_CAPS.valueMax);
  if (typeof value === 'boolean') return value;
  if (isFiniteNumber(value)) return value;
  return null;
}

// ─── Field bounding ───────────────────────────────────────────────────────────

/**
 * Bound and structurally validate one form field. Returns the bounded field, or
 * `null` when the field is unusable (missing key / label, or an unknown input
 * type). Pure; never throws.
 */
export function boundField(field: PhilCardField): PhilCardField | null {
  if (!isNonEmptyString(field.key) || !isNonEmptyString(field.label)) return null;
  if (!CARD_FIELD_TYPES.includes(field.type)) return null;

  const bounded: PhilCardField = {
    key: boundText(field.key, CARD_CAPS.keyMax),
    label: boundText(field.label, CARD_CAPS.labelMax),
    type: field.type,
  };
  const value = boundFieldValue(field.value);
  if (value !== undefined) bounded.value = value;
  if (typeof field.required === 'boolean') bounded.required = field.required;
  if (Array.isArray(field.options)) {
    const options = field.options
      .filter(isNonEmptyString)
      .slice(0, CARD_CAPS.maxOptions)
      .map((opt) => boundText(opt, CARD_CAPS.optionMax));
    if (options.length > 0) bounded.options = options;
  }
  return bounded;
}

// ─── Citation bounding ────────────────────────────────────────────────────────

/** Keep only shape-valid citations, bounded to `CARD_CAPS.maxCitations`. Pure. */
export function boundCitations(citations: readonly PhilCitation[]): PhilCitation[] {
  const valid: PhilCitation[] = [];
  for (const raw of citations) {
    if (!isPhilCitation(raw)) continue;
    valid.push(raw);
    if (valid.length >= CARD_CAPS.maxCitations) break;
  }
  return valid;
}

// ─── Factual-claim detection ──────────────────────────────────────────────────

/**
 * True when the card ASSERTS a factual claim about the org and therefore needs at
 * least one citation. A `summary` (free-form prose Phil authored about the org) is
 * the factual surface; a pre-filled `value` on a non-structural field likewise
 * asserts a fact. A purely STRUCTURAL card (a title plus blank fields, no summary,
 * no pre-filled values) makes no factual claim and needs no citation. Pure.
 */
export function cardAssertsFactualClaim(card: PhilCard): boolean {
  // A `plan` card names what Phil intends to do THIS TURN (tool names + why).
  // That is agent task decomposition, not a claim about the org, so a summary
  // here does not trip cite-or-strip. Any other kind with a summary still does.
  if (card.kind === 'plan') return false;
  if (isNonEmptyString(card.summary)) return true;
  for (const field of card.fields ?? []) {
    // A pre-filled non-empty default value is a factual assertion (Phil claims
    // this is the org's value); a blank field is structural.
    if (typeof field.value === 'string' && field.value.trim().length > 0) return true;
    if (typeof field.value === 'number' && Number.isFinite(field.value)) return true;
  }
  return false;
}

// ─── The card bounding pass (clamp every count + length) ─────────────────────

/**
 * Clamp a candidate card to `CARD_CAPS`: bound the id / kind / title / summary,
 * cap + bound the fields (dropping unusable ones), cap the actions, and keep only
 * shape-valid bounded citations. Returns the bounded card. PURE: it does not
 * decide validity (that is `validateCard`); it only bounds. Never throws.
 */
export function boundCard(card: PhilCard): PhilCard {
  const bounded: PhilCard = {
    id: boundText(card.id, CARD_CAPS.idMax),
    kind: boundText(card.kind, CARD_CAPS.kindMax),
    title: boundText(card.title, CARD_CAPS.titleMax),
  };

  const summary =
    typeof card.summary === 'string' ? boundText(card.summary, CARD_CAPS.summaryMax) : '';
  if (summary.length > 0) bounded.summary = summary;

  if (Array.isArray(card.fields)) {
    const fields: PhilCardField[] = [];
    for (const field of card.fields.slice(0, CARD_CAPS.maxFields)) {
      const boundedField = boundField(field);
      if (boundedField) fields.push(boundedField);
    }
    if (fields.length > 0) bounded.fields = fields;
  }

  if (Array.isArray(card.actions) && card.actions.length > 0) {
    const actions: TaskActionV1[] = card.actions.slice(0, CARD_CAPS.maxActions);
    bounded.actions = actions;
  }

  if (card.data && typeof card.data === 'object') bounded.data = card.data;

  if (Array.isArray(card.citations) && card.citations.length > 0) {
    const citations = boundCitations(card.citations);
    if (citations.length > 0) bounded.citations = citations;
  }

  return bounded;
}

// ─── The validate pass (structure + caps + cite-or-strip) ────────────────────

/**
 * Validate + bound one candidate card under Phil's evidence discipline. The pipeline:
 *   1. Reject a card without a usable id / kind / title (the open `kind` is allowed
 *      to be ANY non-empty string, so an unknown renderer kind still passes).
 *   2. `boundCard`: clamp every count + length; drop unusable fields; keep only
 *      shape-valid citations.
 *   3. Cite-or-strip: if the bounded card asserts a factual claim about the org, it
 *      MUST carry >= 1 shape-valid citation, else the card is DROPPED (return
 *      `null`). A purely structural card (no summary, no pre-filled values) passes
 *      with no citation.
 * Returns the bounded, valid card, or `null` to DROP it. PURE; never throws. Live
 * citation resolution is the builder's async concern; this is the shape gate.
 */
export function validateCard(card: PhilCard): PhilCard | null {
  if (!isNonEmptyString(card.id) || !isNonEmptyString(card.kind) || !isNonEmptyString(card.title)) {
    return null;
  }
  const bounded = boundCard(card);
  if (bounded.id.length === 0 || bounded.kind.length === 0 || bounded.title.length === 0) {
    return null;
  }
  if (cardAssertsFactualClaim(bounded)) {
    const citations = bounded.citations ?? [];
    if (citations.length === 0) return null;
  }
  return bounded;
}
