import type { ApplicationRow } from '../hooks/usePortfolioData';

export type GrantOpportunitySummary = {
  funder_name: string | null;
  title: string | null;
  deadline: string | null;
};

export type EnrichedApplicationRow = ApplicationRow & {
  grant_opportunity?: GrantOpportunitySummary | null;
};

/**
 * A pasted link is not a name.
 *
 * `notes` is a free-text field, and an application created from a pasted URL puts
 * that URL there. Using it as the funder made cards titled
 * "grants.gov/opportunity/34981", which reads as broken data rather than as a
 * grant somebody is working on. A URL is still useful, just not as a label.
 */
export function looksLikeUrl(value: string): boolean {
  const text = value.trim().toLowerCase();
  if (text.length === 0) return false;
  if (/^(https?:\/\/|www\.)/.test(text)) return true;
  // A bare domain with a path or a known TLD, e.g. "grants.gov/opportunity/34981".
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/.test(text) && !text.includes(' ');
}

export function applicationFunder(application: EnrichedApplicationRow): string {
  const fromOpp = application.grant_opportunity?.funder_name?.trim();
  if (fromOpp) return fromOpp;
  const notes = typeof application.notes === 'string' ? application.notes.trim() : '';
  if (notes && notes.length <= 80 && !notes.startsWith('[seed:') && !looksLikeUrl(notes)) {
    return notes;
  }
  return 'Funder not specified';
}

/**
 * The name shown on the card, in order of how much it actually tells a reader:
 * the opportunity title, else the funder, else an honest placeholder. Never a
 * URL, and never an empty string.
 */
export function applicationTitle(application: EnrichedApplicationRow): string {
  const fromOpp = application.grant_opportunity?.title?.trim();
  if (fromOpp) return fromOpp;
  const funder = applicationFunder(application);
  if (funder !== 'Funder not specified') return funder;
  return 'Untitled application';
}

/** Rows created without a parsed NOFO opportunity link are not real tracked applications. */
export function isUntrackedApplication(application: EnrichedApplicationRow): boolean {
  return !application.grant_opportunity_id;
}

export function eligibilitySummary(application: EnrichedApplicationRow): string | null {
  const reasons = application.match_reasons;
  if (!Array.isArray(reasons) || reasons.length === 0) return null;
  const first = reasons.find((r) => typeof r === 'string' && r.trim().length > 0);
  return first?.trim() ?? null;
}

const TEXT_CHANNELS = new Set(['imessage', 'sms', 'text', 'phone']);

/**
 * Returns true when the application's creation ledger (`creation_context`)
 * records that the NOFO or intake arrived via text/SMS/iMessage to Phil.
 */
export function isAskedByText(application: EnrichedApplicationRow): boolean {
  const ctx = application.creation_context;
  if (!ctx || typeof ctx !== 'object' || Array.isArray(ctx)) return false;
  const record = ctx as Record<string, unknown>;
  if (record.asked_by_text === true) return true;
  for (const key of ['channel', 'source', 'via', 'origin']) {
    const val = record[key];
    if (typeof val === 'string' && TEXT_CHANNELS.has(val.trim().toLowerCase())) {
      return true;
    }
  }
  return false;
}

const MONTH_ABBR = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

export function formatDeadlineBadge(
  rawDate: string | null | undefined,
): { month: string; day: string } | null {
  if (!rawDate || typeof rawDate !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(rawDate.trim());
  if (!m) return null;
  const monthIdx = Number(m[2]) - 1;
  const dayNum = Number(m[3]);
  if (monthIdx < 0 || monthIdx > 11 || dayNum < 1 || dayNum > 31) return null;
  return {
    month: MONTH_ABBR[monthIdx],
    day: String(dayNum),
  };
}
