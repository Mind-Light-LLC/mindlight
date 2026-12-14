/**
 * The shape of `message.reasoningSummary`, and the one guarded parse that turns
 * the raw envelope value into it.
 *
 * Why this is a union rather than a single interface: the live v3 envelope
 * declares `message.reasoningSummary: string | null`
 * (`src/types/philEnvelope.ts`), but persisted turns and the legacy
 * `philEnvelope` pass-through (which types the field `unknown`) still carry the
 * older structured object that `ReasoningSummaryCard` renders as a title, a
 * summary line, sections and bullets. Both reach the same card, so both are
 * named here instead of the card taking `any` and reading whatever it likes.
 *
 * `PhilMessage` carries an index signature, so `msg.reasoningSummary` arrives as
 * `unknown`. `parsePhilReasoningSummary` is the single place that narrowing
 * happens; past it the card reads declared fields only, so renaming one of them
 * fails at `tsc` instead of silently rendering an empty disclosure.
 */

/** One titled group of bullet items in a structured reasoning summary. */
export interface PhilReasoningSummarySection {
  key?: string;
  title?: string;
  items?: string[];
}

/** The legacy structured form: a heading plus either sections or flat bullets. */
export interface PhilStructuredReasoningSummary {
  title?: string;
  summary?: string;
  sections?: PhilReasoningSummarySection[];
  bullets?: string[];
}

/** What the card accepts: the v3 plain string, or the legacy structured object. */
export type PhilReasoningSummary = string | PhilStructuredReasoningSummary;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

const asStringArray = (value: unknown): string[] | undefined =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : undefined;

const asSections = (value: unknown): PhilReasoningSummarySection[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  return value.filter(isPlainObject).map((section) => ({
    key: asString(section.key),
    title: asString(section.title),
    items: asStringArray(section.items),
  }));
};

/**
 * Narrow the raw envelope value to something the card can render, or `null` when
 * it is neither a non-empty string nor an object. Unknown keys on the object are
 * dropped rather than passed through, so the card never reads a field this
 * module has not named.
 */
export function parsePhilReasoningSummary(value: unknown): PhilReasoningSummary | null {
  if (typeof value === 'string') {
    return value.trim() ? value : null;
  }
  if (!isPlainObject(value)) return null;
  return {
    title: asString(value.title),
    summary: asString(value.summary),
    sections: asSections(value.sections),
    bullets: asStringArray(value.bullets),
  };
}
