/**
 * Parse the structured funder facts out of the grounded search reply
 * (Edge / Deno runtime).
 *
 * This is a SECOND, independent pass over the same JSON that
 * `parseLiveScanCandidates` already read. That is deliberate. The existing
 * parser and the verification path built on it are shipped and load-bearing:
 * they decide which rows are allowed to reach a user at all. Extending them to
 * carry ten more optional fields would put a regression risk on the one function
 * that enforces cite-or-strip, for no benefit. Facts are additive decoration on
 * rows that already survived, so they get their own pass, keyed by the same
 * normalized URL key the verifier produces.
 *
 * Every field is optional and defaults to unknown rather than to a value.
 * `invitationOnly: null` means the page did not say, which must never be read as
 * "open to applications"; that distinction is the whole point of the ruled-out
 * list downstream.
 *
 * Pure module: no Deno, no DB, no fetch. No `any`. No em dashes.
 */

import { normalizeUrlKey } from './grantLiveScan.io.ts';
import { EMPTY_FACTS, type CandidateFacts } from './grantDiscoveryLadder.io.ts';
import { detailsFromEntry } from './grantDiscoveryDetails.io.ts';

const LIST_MAX = 6;
const PHRASE_MAX = 60;
const ASK_FORMAT_MAX = 120;

/** Award figures beyond this are a parse error, not a grant. */
const AMOUNT_CEILING = 1_000_000_000;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function firstDefined(source: Record<string, unknown>, keys: readonly string[]): unknown {
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

/**
 * Read a currency-ish value. Accepts a number, or a string like "$250,000" or
 * "250k". Returns null on anything else, including a bare range, which the
 * caller splits before calling this.
 */
export function parseAmount(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 && value < AMOUNT_CEILING ? value : null;
  }
  if (typeof value !== 'string') return null;
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[$,\s]/g, '');
  const match = /^(\d+(?:\.\d+)?)(k|m)?$/.exec(cleaned);
  if (!match) return null;
  let amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  if (match[2] === 'k') amount *= 1_000;
  if (match[2] === 'm') amount *= 1_000_000;
  return amount > 0 && amount < AMOUNT_CEILING ? amount : null;
}

/** Split "100000 to 300000" or "$100k - $300k" into its two ends. */
function parseAmountRange(value: unknown): { min: number | null; max: number | null } | null {
  if (typeof value !== 'string') return null;
  const parts = value.split(/\bto\b|-|–|—/).map((part) => part.trim());
  if (parts.length < 2) return null;
  const min = parseAmount(parts[0]);
  const max = parseAmount(parts[parts.length - 1]);
  if (min === null && max === null) return null;
  return { min, max };
}

/** A percentage from a number or a string like "20%" or "20 percent". */
export function parsePercent(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
  }
  if (typeof value !== 'string') return null;
  const match = /(\d+(?:\.\d+)?)\s*(?:%|percent)?/.exec(value.trim());
  if (!match) return null;
  const percent = Number(match[1]);
  return Number.isFinite(percent) && percent >= 0 && percent <= 100 ? percent : null;
}

/**
 * A tri-state boolean. Anything unrecognized stays null, because guessing false
 * here is exactly the failure that would hide an invitation-only funder.
 */
export function parseTriState(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();
  if (text === '') return null;
  if (['true', 'yes', 'y', '1'].includes(text)) return true;
  if (['false', 'no', 'n', '0'].includes(text)) return false;
  // Prose the model sometimes returns instead of a boolean.
  if (/invitation only|by invitation|no unsolicited|not accepting unsolicited/.test(text)) {
    return true;
  }
  if (/unsolicited (are |is )?(accepted|welcome)|open (application|competition)/.test(text)) {
    return false;
  }
  return null;
}

/** Days from a number or a string like "30 days" or "6 to 8 weeks". */
export function parseDays(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 && value < 3_650 ? Math.round(value) : null;
  }
  if (typeof value !== 'string') return null;
  const text = value.trim().toLowerCase();
  const weeks = /(\d+)(?:\s*(?:to|-|–)\s*(\d+))?\s*week/.exec(text);
  if (weeks) {
    const high = Number(weeks[2] ?? weeks[1]);
    return Number.isFinite(high) ? high * 7 : null;
  }
  const months = /(\d+)(?:\s*(?:to|-|–)\s*(\d+))?\s*month/.exec(text);
  if (months) {
    const high = Number(months[2] ?? months[1]);
    return Number.isFinite(high) ? high * 30 : null;
  }
  const days = /(\d+)(?:\s*(?:to|-|–)\s*(\d+))?\s*day/.exec(text);
  if (days) {
    const high = Number(days[2] ?? days[1]);
    return Number.isFinite(high) ? high : null;
  }
  return null;
}

/** Normalize a list field that may arrive as an array or a delimited string. */
export function parseList(value: unknown): string[] {
  const raw: string[] = Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : typeof value === 'string'
      ? value.split(/[,;/]|\band\b/)
      : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const normal = entry.trim().toLowerCase().slice(0, PHRASE_MAX);
    if (normal.length > 1 && !seen.has(normal)) {
      seen.add(normal);
      out.push(normal);
    }
    if (out.length >= LIST_MAX) break;
  }
  return out;
}

function parseAskFormat(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length < 2) return null;
  return trimmed.length <= ASK_FORMAT_MAX ? trimmed : `${trimmed.slice(0, ASK_FORMAT_MAX - 1)}…`;
}

/** Read one entry's facts. Exported for direct unit testing. */
export function factsFromEntry(entry: Record<string, unknown>): CandidateFacts {
  const rangeSource = firstDefined(entry, ['amountRange', 'awardRange', 'amount', 'awardSize']);
  const range = parseAmountRange(rangeSource);

  const min =
    parseAmount(firstDefined(entry, ['amountMin', 'awardMin', 'minAward'])) ?? range?.min ?? null;
  const max =
    parseAmount(firstDefined(entry, ['amountMax', 'awardMax', 'maxAward', 'ceiling'])) ??
    range?.max ??
    parseAmount(rangeSource) ??
    null;

  const deadlineText = typeof entry.deadline === 'string' ? entry.deadline.toLowerCase() : '';
  const rollingFlag = parseTriState(firstDefined(entry, ['rolling', 'yearRound', 'isRolling']));

  return {
    amountMin: min,
    amountMax: max,
    matchPercent: parsePercent(
      firstDefined(entry, ['matchPercent', 'matchRequired', 'costShare', 'match']),
    ),
    invitationOnly: parseTriState(
      firstDefined(entry, ['invitationOnly', 'byInvitation', 'unsolicited', 'applicationAccess']),
    ),
    eligibleApplicantTypes: parseList(
      firstDefined(entry, [
        'eligibleApplicantTypes',
        'eligibleApplicants',
        'applicantTypes',
        'whoMayApply',
      ]),
    ),
    geographies: parseList(
      firstDefined(entry, [
        'geographies',
        'geographicFocus',
        'geography',
        'servingArea',
        'regions',
      ]),
    ),
    focusAreas: parseList(
      firstDefined(entry, ['focusAreas', 'programAreas', 'focus', 'categories', 'fundingAreas']),
    ),
    askFormat: parseAskFormat(
      firstDefined(entry, ['askFormat', 'howToApply', 'applicationFormat', 'submission', 'ask']),
    ),
    responseDays: parseDays(
      firstDefined(entry, ['responseDays', 'responseTime', 'decisionTime', 'turnaround']),
    ),
    // "Rolling" in the deadline field is the most common way this arrives, so it
    // counts even when no dedicated flag was returned.
    rolling:
      rollingFlag ?? (/rolling|year round|year-round|ongoing/.test(deadlineText) ? true : null),
    details: detailsFromEntry(entry),
  };
}

/**
 * Facts for every entry in the reply, keyed by the same normalized URL key the
 * verifier assigns, so a caller can look up facts for a row it already trusts.
 *
 * Never throws. An unparseable reply yields an empty map, which downstream is
 * indistinguishable from "the model returned no facts": every row is then scored
 * on `EMPTY_FACTS` and reported with its unknowns, which is the honest outcome.
 */
export function parseDiscoveryFacts(raw: string): Map<string, CandidateFacts> {
  const byUrlKey = new Map<string, CandidateFacts>();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return byUrlKey;
  }

  const container = asRecord(parsed);
  const list: unknown = Array.isArray(parsed)
    ? parsed
    : container
      ? (container.opportunities ?? container.grants ?? container.results)
      : null;
  if (!Array.isArray(list)) return byUrlKey;

  for (const entry of list) {
    const obj = asRecord(entry);
    if (!obj) continue;
    const url = firstDefined(obj, ['applicationUrl', 'url', 'link', 'sourceUrl']);
    if (typeof url !== 'string') continue;
    const key = normalizeUrlKey(url);
    if (!key || byUrlKey.has(key)) continue;
    byUrlKey.set(key, factsFromEntry(obj));
  }
  return byUrlKey;
}

export { EMPTY_FACTS };
