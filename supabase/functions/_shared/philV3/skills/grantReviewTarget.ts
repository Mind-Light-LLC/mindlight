/**
 * Which application does "check Maria's budget" mean? (Edge / Deno runtime.)
 *
 * When the page gives grant_review no application id, this picks the ONE open
 * application whose funder or owner the request names. It never guesses: no
 * name in the request, or a name that fits no open application, resolves to
 * `none`; a name that fits two or more resolves to `ambiguous` and the skill asks
 * which one. Decided applications (submitted, awarded, declined, dismissed) are
 * never candidates, so a closed one cannot be picked by accident.
 *
 * Product fact only (how a nonprofit names its own grants), no model fact. Pure:
 * no I/O, no `any`, no em dashes.
 */

import { isDecidedStatus } from './grantReview.io.ts';

/** One application the resolver may pick, as the checks port lists it. */
export interface ReviewTargetCandidate {
  applicationId: string;
  status: string;
  funderName: string | null;
  opportunityTitle: string | null;
  ownerName: string | null;
}

export type ReviewTargetResolution =
  | { kind: 'none' }
  | { kind: 'one'; applicationId: string }
  | { kind: 'ambiguous'; candidates: ReviewTargetCandidate[] };

/** Bound on how many options the ask lists. */
const ASK_MAX = 4;

/** Words too common in funder names to identify one on their own. */
const GENERIC_WORDS: ReadonlySet<string> = new Set([
  'the',
  'and',
  'for',
  'of',
  'foundation',
  'fund',
  'trust',
  'family',
  'community',
  'charitable',
  'county',
  'state',
  'city',
  'grant',
  'grants',
  'program',
  'department',
  'national',
  'california',
]);

function fold(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

function hasPhrase(haystack: string, phrase: string): boolean {
  const needle = fold(phrase).trim();
  return needle.length >= 3 && haystack.includes(` ${needle} `);
}

/** A funder is named by its full name or its first distinctive word. */
function namesFunder(text: string, funder: string | null): boolean {
  if (!funder) return false;
  if (hasPhrase(text, funder)) return true;
  const first = fold(funder)
    .trim()
    .split(' ')
    .find((w) => w.length >= 4 && !GENERIC_WORDS.has(w));
  return first !== undefined && hasPhrase(text, first);
}

/** A teammate is named by full name or first name (three letters or more). */
function namesPerson(text: string, name: string | null): boolean {
  if (!name) return false;
  if (hasPhrase(text, name)) return true;
  const first = fold(name).trim().split(' ')[0] ?? '';
  return first.length >= 3 && hasPhrase(text, first);
}

/**
 * Resolve the request to one open application. When the request names both a
 * funder and a teammate, an application must fit both.
 */
export function resolveReviewTarget(
  requestText: string,
  candidates: readonly ReviewTargetCandidate[],
): ReviewTargetResolution {
  const text = fold(requestText);
  const open = candidates.filter((c) => c.applicationId && !isDecidedStatus(c.status ?? ''));
  const byFunder = open.filter(
    (c) => namesFunder(text, c.funderName) || namesFunder(text, c.opportunityTitle),
  );
  const byPerson = open.filter((c) => namesPerson(text, c.ownerName));
  let matches: ReviewTargetCandidate[];
  if (byFunder.length > 0 && byPerson.length > 0) {
    matches = byFunder.filter((c) => byPerson.includes(c));
  } else {
    matches = byFunder.length > 0 ? byFunder : byPerson;
  }
  if (matches.length === 0) return { kind: 'none' };
  if (matches.length === 1) return { kind: 'one', applicationId: matches[0].applicationId };
  return { kind: 'ambiguous', candidates: matches };
}

function optionLabel(c: ReviewTargetCandidate): string {
  const what = c.funderName ?? c.opportunityTitle ?? 'an untitled application';
  return c.ownerName ? `${what} (${c.ownerName})` : what;
}

/** The question asked instead of a guess. Names each option; no em dash. */
export function ambiguousTargetQuestion(candidates: readonly ReviewTargetCandidate[]): string {
  const shown = candidates.slice(0, ASK_MAX).map(optionLabel);
  const more = candidates.length > ASK_MAX ? `, and ${candidates.length - ASK_MAX} more` : '';
  return (
    `That fits ${candidates.length} open applications: ${shown.join('; ')}${more}. ` +
    'Which one should I check? You can also open it and ask again.'
  );
}

/** The slice of the checks port the resolver reads. */
export interface ReviewTargetSource {
  reviewChecksEnabled?(nonprofitId: string): Promise<boolean>;
  listReviewTargets?(nonprofitId: string): Promise<ReviewTargetCandidate[]>;
}

/**
 * Resolve through the port, behind `phil.review_checks`. Flag off, a port without
 * the reads, or any read failure is `none`, which keeps today's behavior.
 */
export async function resolveReviewTargetFromPort(
  port: ReviewTargetSource,
  nonprofitId: string,
  requestText: string,
): Promise<ReviewTargetResolution> {
  if (!port.reviewChecksEnabled || !port.listReviewTargets) return { kind: 'none' };
  try {
    if (!(await port.reviewChecksEnabled(nonprofitId))) return { kind: 'none' };
    return resolveReviewTarget(requestText, await port.listReviewTargets(nonprofitId));
  } catch {
    return { kind: 'none' };
  }
}
