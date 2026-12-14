/**
 * Phil shift_fill_draft pure helpers (Edge / Deno runtime).
 *
 * Intent matching, subject extraction, the unfilled test, and the deterministic
 * outreach message. No I/O, no provider, no DB, no `any`. No em dashes. The
 * message never asks for money and never names a volunteer: it is written to
 * the organization's volunteers as a group, for the human to edit and send.
 */

/** One volunteer opportunity as the port returns it (non-PII fields only). */
export interface ShiftOpportunity {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  location: string | null;
  isVirtual: boolean;
  volunteersNeeded: number | null;
  volunteersFilled: number | null;
  contactName: string | null;
  status: string | null;
}

/** Phrasings that ask for a message to fill a shift. Lowercase. */
const FILL_PHRASES: readonly string[] = [
  'fill the shift',
  'fill this shift',
  'fill an open shift',
  'fill open shift',
  'fill the open shift',
  'fill our shift',
  'fill the volunteer',
  'fill our volunteer',
  'fill the open volunteer',
  'find volunteers for',
  'find volunteers to cover',
  'recruit volunteers for',
  'volunteer outreach',
  'shift fill',
  'cover the shift',
  'cover this shift',
  'need volunteers for',
  'need more volunteers for',
];

/** True when the text asks for outreach that fills a volunteer shift. Pure. */
export function matchesShiftFillIntent(text: string): boolean {
  const lower = text.toLowerCase();
  return FILL_PHRASES.some((phrase) => lower.includes(phrase));
}

/**
 * Best-effort extract of the opportunity title from free text: the text after
 * "for" / "the", with the intent phrase and trailing punctuation removed.
 * Returns '' when nothing usable is found. Pure; never throws.
 */
export function extractShiftQuery(text: string): string {
  const quoted = text.match(/["“]([^"”]{2,80})["”]/);
  if (quoted) return quoted[1].trim();
  const lead = text.match(/\b(?:for|to cover)\s+(?:the\s+|our\s+|a\s+|an\s+)?(.+)$/i);
  if (!lead) return '';
  return lead[1]
    .replace(/[?.!]+$/g, '')
    .replace(/\b(?:shift|shifts|volunteers?|opportunity|please)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Open slots left, or null when the row does not say how many are needed. Pure. */
export function openSlots(opp: ShiftOpportunity): number | null {
  if (opp.volunteersNeeded === null || !Number.isFinite(opp.volunteersNeeded)) return null;
  const filled =
    opp.volunteersFilled !== null && Number.isFinite(opp.volunteersFilled)
      ? opp.volunteersFilled
      : 0;
  return Math.max(0, opp.volunteersNeeded - filled);
}

/** Unfilled means the row states a need and slots remain. Pure. */
export function isUnfilled(opp: ShiftOpportunity): boolean {
  const open = openSlots(opp);
  return open !== null && open > 0;
}

function formatDate(value: string | null): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

/**
 * The deterministic, warm outreach message. States only what the opportunity
 * row carries (title, date, place, open count) and leaves any other detail to
 * the human editing the draft. Always non-empty.
 */
export function buildShiftFillMessage(opp: ShiftOpportunity, orgName: string | null): string {
  const open = openSlots(opp);
  const date = formatDate(opp.startDate);
  const when = date ? ` on ${date}` : '';
  const where = opp.isVirtual ? ' (online)' : opp.location ? ` at ${opp.location}` : '';
  const need =
    open !== null && open > 0
      ? `We still have ${open} ${open === 1 ? 'spot' : 'spots'} open`
      : 'We still have spots open';
  const reply = opp.contactName
    ? `If you can help, reply to this message and ${opp.contactName} will confirm your place.`
    : 'If you can help, reply to this message and we will confirm your place.';
  const org = orgName && orgName.trim().length > 0 ? orgName.trim() : 'our team';
  return (
    'Hi everyone,\n\n' +
    `${need} for ${opp.title.trim()}${when}${where}. ` +
    'Even one shift makes a real difference, and we would be glad to have you with us.\n\n' +
    `${reply}\n\nThank you for all you do,\n${org}`
  );
}

/** Copy. Makes no factual claim; names no domain, URL, or email. */
export const SHIFT_ASK_TEXT = 'Which shift or volunteer opportunity should I write to fill?';
export const SHIFT_LOOKUP_FAILED_TEXT =
  'I could not draft that message right now. Please try again in a moment.';
