import type { PhilCard } from '@/types/philEnvelope';

/**
 * The grant card's view model: what each section of `PhilGrantDecisionCard` shows.
 *
 * Every row is a fact the funder's page stated. A fact the page did not state
 * produces no row, except the three named in `finePrintRows`; a section with no
 * rows says so once, rather than printing "Not stated" eight times. Cards persisted before the separate fields existed
 * (2026-10-06) still carry the merged `eligibility` and `amount` strings, so the
 * model falls back to those and an old turn renders as it did.
 *
 * No `any`. No em dashes.
 */

export interface GrantFactRow {
  label: string;
  value: string;
}

export interface GrantCardSection {
  id: 'amount' | 'deadlines' | 'who' | 'fine-print' | 'how';
  title: string;
  rows: GrantFactRow[];
}

export interface GrantEligibilityCheck {
  kind: 'ok' | 'warn';
  text: string;
}

export interface GrantCardView {
  funder: string;
  program: string;
  fit: string;
  fitPercent: number;
  daysLeftCount: number | null;
  deadlineDisplay: string;
  awardDisplay: string;
  eligibilityChecks: GrantEligibilityCheck[];
  sourceDomain: string | null;
  sections: GrantCardSection[];
  whyItFits: string[];
  missing: string | null;
  sourceUrl: string;
}

const NOT_STATED = 'Not stated';

/** Decode common HTML entities from scraped NOFO / Grants.gov strings without em dashes. */
export function cleanGrantText(raw: string): string {
  return raw
    .replace(/&(?:ndash|mdash|#8211|#8212|#x2013|#x2014);/gi, '-')
    .replace(/\u2014|\u2013/g, '-')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/&quot;|&#34;|&#x22;/gi, '"')
    .replace(/&apos;|&#39;|&#x27;|&#8217;|&#x2019;/gi, "'")
    .replace(/&lt;|&#60;/gi, '<')
    .replace(/&gt;|&#62;/gi, '>')
    .replace(/&amp;|&#38;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function text(data: Record<string, unknown>, key: string): string | null {
  const value = data[key];
  if (typeof value !== 'string') return null;
  const trimmed = cleanGrantText(value);
  return trimmed && trimmed !== NOT_STATED ? trimmed : null;
}

function num(data: Record<string, unknown>, key: string): number | null {
  const value = data[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function list(data: Record<string, unknown>, key: string): string[] {
  const value = data[key];
  return Array.isArray(value)
    ? value
        .filter((entry): entry is string => typeof entry === 'string')
        .map(cleanGrantText)
        .filter((entry) => entry !== '')
    : [];
}

function money(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

function row(label: string, value: string | null): GrantFactRow[] {
  return value ? [{ label, value }] : [];
}

/** Whole days from `now` to a stated calendar date, or null when there is no date. */
export function daysLeft(deadline: string | null, now: Date): number | null {
  if (!deadline || !/\d{4}/.test(deadline)) return null;
  const due = Date.parse(deadline);
  if (!Number.isFinite(due)) return null;
  const days = Math.ceil((due - now.getTime()) / 86_400_000);
  return days >= 0 ? days : null;
}

function amountRange(data: Record<string, unknown>): string | null {
  const min = num(data, 'amountMin');
  const max = num(data, 'amountMax');
  if (min !== null && max !== null) {
    return min === max ? money(max) : `${money(min)} to ${money(max)}`;
  }
  if (max !== null) return `Up to ${money(max)}`;
  if (min !== null) return `From ${money(min)}`;
  return text(data, 'amount');
}

function deadlineRows(data: Record<string, unknown>, now: Date): GrantFactRow[] {
  const loi = text(data, 'loiDeadline');
  const full = text(data, 'fullProposalDeadline');
  const display = text(data, 'deadline');
  const rows: GrantFactRow[] = [...row('Letter of inquiry', loi)];
  if (full) rows.push({ label: 'Full proposal', value: full });
  else if (display) rows.push({ label: loi ? 'Full proposal' : 'Deadline', value: display });
  const left = daysLeft(loi ?? full ?? display, now);
  if (left !== null) {
    rows.push({ label: 'Days left', value: left === 1 ? '1 day' : `${left} days` });
  }
  return rows;
}

function whoRows(data: Record<string, unknown>): GrantFactRow[] {
  const types = list(data, 'eligibleApplicantTypes');
  const places = list(data, 'geographies');
  const invitation = data.invitationOnly;
  const rows: GrantFactRow[] = [
    ...row('Applicant types', types.join(', ') || null),
    ...row('Geography', places.join(', ') || null),
    ...row('Focus areas', list(data, 'focusAreas').join(', ') || null),
  ];
  if (invitation === true) rows.push({ label: 'Access', value: 'By invitation only' });
  if (invitation === false) rows.push({ label: 'Access', value: 'Open to applications' });
  if (types.length === 0 && places.length === 0) {
    rows.unshift(...row('Eligibility', text(data, 'eligibility')));
  }
  return rows;
}

/**
 * Cash match, application format, and response time always show, as "Not stated"
 * when the page was silent: a missing match row reads as "no match", and a missing
 * response row as "no wait", which are exactly the guesses this card must not invite.
 */
function named(label: string, value: string | null): GrantFactRow {
  return { label, value: value ?? NOT_STATED };
}

function finePrintRows(data: Record<string, unknown>): GrantFactRow[] {
  const cap = num(data, 'indirectCostCap');
  return [
    named('Cash match required', text(data, 'matchRequired')),
    ...row('Cost share', text(data, 'costShare')),
    ...row('Indirect cost cap', cap === null ? null : `${cap}%`),
    named('Response time', text(data, 'responseTime')),
  ];
}

function howRows(data: Record<string, unknown>): GrantFactRow[] {
  return [
    named('Application format', text(data, 'askFormat')),
    ...row('Portal', text(data, 'applicationPortal')),
    ...row('Registration', list(data, 'registrationNeeds').join(', ') || null),
    ...row('Contact', text(data, 'programContact')),
    ...row('Opportunity number', text(data, 'opportunityNumber')),
  ];
}

function whyItFits(data: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const key of ['whyMatch', 'whyFit', 'rankReason']) {
    const value = text(data, key);
    if (value && !out.includes(value)) out.push(value);
  }
  return out;
}

function deriveFitPercent(data: Record<string, unknown>, fit: string): number {
  const explicit = num(data, 'fitPercent');
  if (explicit !== null) return Math.max(50, Math.min(99, Math.round(explicit)));
  if (fit.toLowerCase() === 'strong') return 92;
  if (fit.toLowerCase() === 'possible') return 78;
  return 70;
}

function deriveEligibilityChecks(data: Record<string, unknown>): GrantEligibilityCheck[] {
  const raw = Array.isArray(data.eligibilityChecks)
    ? data.eligibilityChecks.filter(
        (x): x is GrantEligibilityCheck =>
          Boolean(x) &&
          typeof x === 'object' &&
          ((x as { kind?: unknown }).kind === 'ok' || (x as { kind?: unknown }).kind === 'warn') &&
          typeof (x as { text?: unknown }).text === 'string',
      )
    : [];
  if (raw.length > 0) return raw;
  const checks: GrantEligibilityCheck[] = [];
  const verified =
    [...list(data, 'eligibleApplicantTypes'), ...list(data, 'geographies')].join(' · ') ||
    text(data, 'eligibility');
  if (verified) checks.push({ kind: 'ok', text: verified });
  const warnText = text(data, 'matchRequired')
    ? `Match: ${text(data, 'matchRequired')}`
    : text(data, 'missing');
  if (warnText) checks.push({ kind: 'warn', text: warnText });
  return checks;
}

function parseSourceDomain(url: string): string | null {
  try {
    return url ? new URL(url).hostname.replace(/^www\./i, '') : null;
  } catch {
    return null;
  }
}

export function grantCardView(card: PhilCard, now: Date): GrantCardView | null {
  const data = card.data;
  if (!data || typeof data !== 'object') return null;
  const awards = num(data, 'awardsCount');
  const fit = text(data, 'fit') ?? NOT_STATED;
  const loi = text(data, 'loiDeadline');
  const full = text(data, 'fullProposalDeadline');
  const display = text(data, 'deadline');
  const sourceUrl = text(data, 'sourceUrl') ?? '';
  const funder = cleanGrantText(card.title);
  return {
    funder,
    program: text(data, 'program') ?? funder,
    fit,
    fitPercent: deriveFitPercent(data, fit),
    daysLeftCount: daysLeft(loi ?? full ?? display, now),
    deadlineDisplay: loi ?? full ?? display ?? 'Rolling',
    awardDisplay: amountRange(data) ?? 'Not stated yet',
    eligibilityChecks: deriveEligibilityChecks(data),
    sourceDomain: parseSourceDomain(sourceUrl),
    sections: [
      {
        id: 'amount',
        title: 'Amount',
        rows: [
          ...row('Per award', amountRange(data)),
          ...row('Awards per cycle', awards === null ? null : String(awards)),
          ...row('Project period', text(data, 'projectPeriod')),
        ],
      },
      { id: 'deadlines', title: 'Deadlines', rows: deadlineRows(data, now) },
      { id: 'who', title: 'Who can apply', rows: whoRows(data) },
      { id: 'fine-print', title: 'Fine print', rows: finePrintRows(data) },
      { id: 'how', title: 'How to apply', rows: howRows(data) },
    ],
    whyItFits: whyItFits(data),
    missing: text(data, 'missing'),
    sourceUrl,
  };
}

export type GrantSaveView =
  { status: 'saved' | 'already_tracked' | 'error'; message: string } | { status: 'saving' };

/** Read a save handler's resolved value, whatever host bound it. */
export function saveOutcomeView(value: unknown): GrantSaveView | null {
  if (!value || typeof value !== 'object' || !('status' in value)) return null;
  const outcome = value as { status: unknown; message?: unknown };
  if (outcome.status === 'saved') {
    return { status: 'saved', message: 'Saved to your grants as Researching.' };
  }
  if (outcome.status === 'already_tracked') {
    return { status: 'already_tracked', message: 'Already in your grants.' };
  }
  if (outcome.status === 'error') {
    const reason = typeof outcome.message === 'string' ? ` ${outcome.message}` : '';
    return { status: 'error', message: `Could not save.${reason}` };
  }
  return null;
}
