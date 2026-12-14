/**
 * The live lookup's PAGE CONFIRM: the top few web pages, fetched SSRF-guarded by the
 * port and read in code (no model) for deadline, amount, and eligibility. Fills only
 * unknowns; drops a row only when it had no deadline and every one on the page passed.
 * No `any`. No em dashes.
 */

import { EMPTY_FACTS, type CandidateFacts } from './grantDiscoveryLadder.io.ts';
import type { VerifiedLiveScanRow } from './grantLiveScan.io.ts';

/** Page-confirm caps. Declared in shim_registry.json as rations. */
export const CONFIRM_BUDGET = { maxPages: 3, pageTimeoutMs: 5_000, maxPageBytes: 300_000 } as const;

export interface PageFacts {
  /** Deadline mentions as ISO dates, in page order. */
  deadlines: string[];
  amountMin: number | null;
  amountMax: number | null;
  invitationOnly: boolean | null;
  nonprofitEligible: boolean | null;
}

const MONTHS =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|' +
  'sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DATE = `(?:(?:${MONTHS})\\.?\\s+\\d{1,2},?\\s+\\d{4}|\\d{1,2}/\\d{1,2}/\\d{4}|\\d{4}-\\d{2}-\\d{2})`;
const DEADLINE_RE = new RegExp(
  `(?:deadline|due date|due by|due on|applications? (?:are )?due|closing date|closes|submit by)[^.]{0,60}?(${DATE})`,
  'gi',
);
const MONEY = '\\$\\s?([\\d,]+(?:\\.\\d+)?)\\s*(k|million)?';
const RANGE_RE = new RegExp(`${MONEY}\\s*(?:to|-|\\u2013)\\s*${MONEY}`, 'i');
const UP_TO_RE = new RegExp(
  `(?:up to|maximum(?: award| grant)?(?: of| is)?|awards? of|grants? of)\\s*${MONEY}`,
  'i',
);
const INVITATION_RE =
  /by invitation only|invitation[- ]only|(?:does|do) not accept unsolicited|no unsolicited/i;
const NONPROFIT_RE =
  /501\s?\(c\)\s?\(3\)|nonprofit organizations? (?:are|is) eligible|eligible applicants?[^.]{0,80}non-?profit/i;

/** Visible text only: scripts, styles, and tags out. */
export function pageText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#36;/g, '$')
    .replace(/\s+/g, ' ');
}

function money(raw: string, unit: string | undefined): number | null {
  const base = Number(raw.replace(/,/g, ''));
  const scale = unit?.toLowerCase() === 'k' ? 1_000 : unit?.toLowerCase() === 'million' ? 1e6 : 1;
  return Number.isFinite(base) && base > 0 ? Math.round(base * scale) : null;
}

/** Read the decision facts off a page. Pure; absent facts come back null or empty. */
export function extractPageFacts(html: string): PageFacts {
  const text = pageText(html);
  const deadlines: string[] = [];
  for (const match of text.matchAll(DEADLINE_RE)) {
    const parsed = Date.parse(match[1].replace(/\.(?=\s)/, ''));
    const iso = Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : null;
    if (iso && !deadlines.includes(iso) && deadlines.length < 5) deadlines.push(iso);
  }
  const range = RANGE_RE.exec(text);
  const upTo = range ? null : UP_TO_RE.exec(text);
  return {
    deadlines,
    amountMin: range ? money(range[1], range[2]) : null,
    amountMax: range
      ? money(range[3], range[4] ?? range[2])
      : upTo
        ? money(upTo[1], upTo[2])
        : null,
    invitationOnly: INVITATION_RE.test(text) ? true : null,
    nonprofitEligible: NONPROFIT_RE.test(text) ? true : null,
  };
}

/** Fill only what the row's facts left unknown. Never overwrites a stated fact. */
export function mergePageFacts(facts: CandidateFacts, page: PageFacts): CandidateFacts {
  const types = facts.eligibleApplicantTypes;
  return {
    ...facts,
    amountMin: facts.amountMin ?? page.amountMin,
    amountMax: facts.amountMax ?? page.amountMax,
    invitationOnly: facts.invitationOnly ?? page.invitationOnly,
    eligibleApplicantTypes: types.length === 0 && page.nonprofitEligible ? ['nonprofit'] : types,
  };
}

/**
 * Confirm the first `maxPages` web rows in the order given (the caller passes them
 * ranked), in parallel. A failed fetch leaves its row exactly as it was.
 */
export async function confirmTopCandidates(args: {
  rows: readonly VerifiedLiveScanRow[];
  facts: ReadonlyMap<string, CandidateFacts>;
  fetchPage: ((url: string) => Promise<string | null>) | undefined;
  now: Date;
}): Promise<{
  rows: VerifiedLiveScanRow[];
  facts: Map<string, CandidateFacts>;
  droppedStale: number;
}> {
  const facts = new Map(args.facts);
  const fetchPage = args.fetchPage;
  if (!fetchPage) return { rows: [...args.rows], facts, droppedStale: 0 };
  const targets = args.rows
    .filter((row) => row.source !== 'grants_gov')
    .slice(0, CONFIRM_BUDGET.maxPages);
  const pages = await Promise.all(
    targets.map((row) => fetchPage(row.applicationUrl).catch(() => null)),
  );
  const today = args.now.toISOString().slice(0, 10);
  const replaced = new Map<string, VerifiedLiveScanRow | null>();
  targets.forEach((row, index) => {
    const html = pages[index];
    if (!html) return;
    const page = extractPageFacts(html);
    let deadline = row.deadline;
    const unknown = !Number.isFinite(Date.parse(row.deadline)) && !/rolling/i.test(row.deadline);
    if (unknown && page.deadlines.length > 0) {
      const open = page.deadlines.filter((iso) => iso >= today).sort();
      if (open.length === 0) return replaced.set(row.urlKey, null);
      deadline = open[0];
    }
    facts.set(row.urlKey, mergePageFacts(facts.get(row.urlKey) ?? EMPTY_FACTS, page));
    replaced.set(row.urlKey, { ...row, deadline, confirmed: true });
  });
  const rows = args.rows.flatMap((row) => {
    const next = replaced.get(row.urlKey);
    return next === null ? [] : [next ?? row];
  });
  return { rows, facts, droppedStale: args.rows.length - rows.length };
}
