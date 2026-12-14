/**
 * Phil grant_live_scan I/O shapes + pure logic (Edge / Deno runtime).
 *
 * Pure data + functions for the LIVE web grant scan: the env flag (default
 * OFF in code, ON in production), the routing predicate (delegates ordinary
 * discovery to the corpus lane's predicate `matchesGrantSearchIntent`, and
 * accelerates a genuine discovery ask that carries an explicit live-web cue, so
 * the two lanes claim the same set), defensive parsing
 * of the grounded model's JSON, row-level cite-or-strip verification (a
 * candidate survives ONLY when its application URL's host is backed by a
 * returned web citation and its deadline is not already past), dedupe-key
 * normalization against the tracked corpus, and the block composer for the
 * result table.
 *
 * Everything here is pure (no Deno, no DB, no fetch) so the Deno suite tests
 * it without a network. The skill body and the port own all effects.
 * No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { PhilV3Block } from '../envelope.ts';
// The corpus lane's discovery predicate, reused so the live lane claims exactly
// the same set. The noun list and the dashboard / intake-form stand-down are
// imported from here too, so the two predicates cannot drift (the documented
// "one predicate cannot drift from the other" invariant). grantSearch does not
// import this module, so there is no cycle.
import {
  GRANT_DISCOVERY_NOUNS,
  matchesGrantSearchIntent,
  namesUiSurfaceOrIntakeForm,
} from './grantSearch.ts';
// The shared report-artifact stand-down: a named report belongs to the report
// recipes, not the discovery lane, even when the message also carries a live-web
// cue. reportArtifact does not import this module, so there is no cycle.
import { namesReportArtifact } from './reportArtifact.ts';

/** Server-side routing flag (NOT a secret, never VITE_-prefixed). Default OFF. */
export const GRANT_LIVE_SCAN_FLAG = 'PHIL_GRANT_LIVE_SCAN_ENABLED';

/** Structural twin of the deps-layer EnvGetter (no cross-import from phil/lib). */
export type LiveScanEnvGetter = (key: string) => string | undefined;

/** True only when the operator explicitly enabled the live scan. */
/**
 * ENUMERATE-THEN-VERIFY, `PHIL_GRANT_ENUMERATE_ENABLED`, **DEFAULT OFF**.
 *
 * Off by default because it changes the SPEND shape of the default discovery lane,
 * not just its quality: one turn goes from a single web search to up to seven. The
 * searches run concurrently so a director does not wait longer, but the bill is
 * real and that is an operator's decision, not a deploy's.
 *
 * With it off, the lane behaves exactly as it does today: one broad sweep, same
 * cite-or-strip, same ladder.
 */
export const GRANT_ENUMERATE_FLAG = 'PHIL_GRANT_ENUMERATE_ENABLED';

export function isFunderEnumerationEnabled(env: LiveScanEnvGetter): boolean {
  const raw = env(GRANT_ENUMERATE_FLAG)?.trim().toLowerCase() ?? '';
  return raw === '1' || raw === 'true' || raw === 'on';
}

export function isGrantLiveScanEnabled(env: LiveScanEnvGetter): boolean {
  const raw = env(GRANT_LIVE_SCAN_FLAG)?.trim().toLowerCase() ?? '';
  return raw === '1' || raw === 'true' || raw === 'on';
}

/**
 * Explicit live-web cues.
 *
 * These used to be REQUIRED, which made the good lane opt-in by phrasing and is
 * why it was invisible. Verified against prod 2026-08-13: "scan the web for new
 * grants" reached `grant_live_scan` and returned verified, citation-backed rows,
 * while "find grants we should apply to", which is what a director actually
 * types, still fell through to the corpus and answered with two fabricated
 * `dev_seed` funders at ranks 2 and 3. A safety property nobody can discover is
 * not a safety property. They are kept because an explicit cue should still work
 * even if the shared discovery predicate below ever narrows.
 */
const LIVE_SCAN_CUES: readonly string[] = [
  'scan the web',
  'search the web',
  'check the web',
  'on the web',
  'from the web',
  'across the web',
  'web scan',
  'live scan',
  'scan online',
  'search online',
  'look online',
  'on the internet',
  'from the internet',
  'outside our system',
  'outside the system',
  'not in our system',
  'not in the system',
  'not already in',
  'beyond our list',
  'outside our list',
  'fresh grants',
  'live grants',
];

/**
 * True when the message is a grant DISCOVERY ask. Pure.
 *
 * LIVE IS NOW THE DEFAULT LANE. Discovery delegates to
 * `matchesGrantSearchIntent`, deliberately rather than growing a second
 * predicate beside it, for three reasons:
 *
 *   - The live lane then claims EXACTLY the set the corpus lane claimed, so the
 *     change is a swap of engine, not a widening of scope.
 *   - That predicate already refuses the things a naive noun match would steal.
 *     `grant_live_scan` registers BEFORE the finance reads in `deps.ts`, so a
 *     bare noun rule would send "how much grant money did we spend" into a
 *     30-second web search. `matchesGrantSearchIntent` requires a discovery verb
 *     or an explicit opportunity noun, and separately refuses a named report
 *     artifact ("a progress report for our funder").
 *   - One predicate cannot drift from the other.
 *
 * The explicit-cue path above the delegation shares the corpus lane's noun list
 * (`GRANT_DISCOVERY_NOUNS`) and both its stand-downs (`namesReportArtifact`,
 * `namesUiSurfaceOrIntakeForm`) via imports, so a cue can accelerate a genuine
 * discovery ask but cannot bypass the guards that keep report recipes and
 * surface / intake asks off the discovery lane, and bare `funding` (which the
 * corpus lane excludes to avoid hijacking finance questions) can never reach
 * the cue path either.
 *
 * `grant_search` keeps its registration and its predicate, so it still answers
 * whenever this skill's flag is off (`match()` short-circuits on the flag) and
 * remains the fallback lane rather than dead code.
 */
export function matchesGrantLiveScanIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const hasNoun = GRANT_DISCOVERY_NOUNS.some((noun) => lower.includes(noun));
  // An explicit live-web cue still accelerates a genuine discovery ask, but it
  // must clear the SAME stand-downs the shared discovery predicate applies (a
  // named report artifact; a dashboard / UI surface / intake-form ask) and the
  // same noun discipline (no bare "funding"), so an incidental web substring
  // ("on the web portal", "from the web forms", "look online") cannot steal a
  // finance, report-recipe, or surface ask into a live multi-web-call scan. The
  // noun list and both stand-downs are imported from grantSearch so the two
  // predicates cannot drift.
  if (
    hasNoun &&
    LIVE_SCAN_CUES.some((cue) => lower.includes(cue)) &&
    !namesReportArtifact(text) &&
    !namesUiSurfaceOrIntakeForm(text)
  ) {
    return true;
  }
  // Owned-records and read/status asks are NOT handled here. They are stood down
  // by `guardGrantDiscovery`, which wraps this skill at registration in
  // `phil/lib/deps.ts`, exactly as it used to wrap grant_search. Keeping that
  // rule in one place is the point: a second copy beside it is how the two drift.
  return matchesGrantSearchIntent(text);
}

/** Hard bound on rows the scan emits (the table stays scannable). */
export const MAX_SCAN_ROWS = 8;
/** Pre-verification candidate bound (parse never returns unbounded lists). */
const MAX_PARSED_CANDIDATES = MAX_SCAN_ROWS * 3;

const TITLE_MAX = 160;
const FUNDER_MAX = 120;
const DEADLINE_MAX = 60;
const URL_MAX = 400;
const WHY_MAX = 300;
const SOURCE_ID_MAX = 200;

/** One opportunity candidate as the grounded model reported it. */
export interface LiveScanCandidate {
  title: string;
  funderName: string;
  /** Display string exactly as reported (e.g. "July 21, 2026" or "Rolling"). */
  deadline: string;
  applicationUrl: string;
  whyFit: string;
}

/** A candidate that survived verification, with its dedupe keys + citation. */
export interface VerifiedLiveScanRow extends LiveScanCandidate {
  urlKey: string;
  titleFunderKey: string;
  webCitation: PhilV3Citation;
  /** Where the row came from. Absent means the web search (every row before 2026-10-05). */
  source?: 'web' | 'grants_gov';
  /** True when the page itself was fetched and read this turn (grantLiveScanConfirm.ts). */
  confirmed?: boolean;
  /** The deterministic lookup score and its one-line reason (grantLiveScanRank.ts). */
  lookup?: { score: number; reason: string };
}

function boundText(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : `${trimmed.slice(0, max - 1)}…`;
}

function readString(source: Record<string, unknown>, keys: readonly string[]): string {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim().length > 0) return value;
  }
  return '';
}

/**
 * Defensive parse of the grounded model's JSON reply. Accepts
 * `{ "opportunities": [...] }` or a bare array; tolerates alternate key
 * spellings; drops anything without a title, funder, and URL. Never throws,
 * never returns an unbounded list.
 */
export function parseLiveScanCandidates(raw: string): LiveScanCandidate[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  const list: unknown = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null
      ? ((parsed as Record<string, unknown>).opportunities ??
        (parsed as Record<string, unknown>).grants ??
        (parsed as Record<string, unknown>).results)
      : null;
  if (!Array.isArray(list)) return [];

  const candidates: LiveScanCandidate[] = [];
  for (const entry of list) {
    if (typeof entry !== 'object' || entry === null) continue;
    const obj = entry as Record<string, unknown>;
    const title = readString(obj, ['title', 'name', 'opportunity']);
    const funderName = readString(obj, ['funderName', 'funder', 'agency', 'grantor']);
    const applicationUrl = readString(obj, ['applicationUrl', 'url', 'link', 'sourceUrl']);
    if (!title || !funderName || !applicationUrl) continue;
    const deadline = readString(obj, ['deadline', 'dueDate', 'closeDate']) || 'Unknown';
    const whyFit = readString(obj, ['whyFit', 'fit', 'rationale', 'why']) || '';
    candidates.push({
      title: boundText(title, TITLE_MAX),
      funderName: boundText(funderName, FUNDER_MAX),
      deadline: boundText(deadline, DEADLINE_MAX),
      applicationUrl: boundText(applicationUrl, URL_MAX),
      whyFit: boundText(whyFit, WHY_MAX),
    });
    if (candidates.length >= MAX_PARSED_CANDIDATES) break;
  }
  return candidates;
}

/** Parse a URL leniently (bare domains get https://). Null when unusable. */
function parseUrl(raw: string): URL | null {
  const value = raw.trim();
  if (value.length === 0) return null;
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url;
  } catch {
    return null;
  }
}

function normalizeHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, '');
}

/**
 * Canonical dedupe key for a URL: `host/path`, lowercased, no www, no query,
 * no hash, no trailing slash. Null when the URL is unusable.
 */
export function normalizeUrlKey(raw: string): string | null {
  const url = parseUrl(raw);
  if (!url) return null;
  const path = url.pathname.replace(/\/+$/, '');
  return `${normalizeHost(url.hostname)}${path}`;
}

/** Canonical dedupe key for a title + funder pair (alnum-collapsed). */
export function titleFunderKey(title: string, funderName: string): string {
  const collapse = (value: string) =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  return `${collapse(title)}|${collapse(funderName)}`;
}

/**
 * Minimal identity row used for dedupe (already camel-mapped). Since 2026-10-05 the
 * real port fills it from what the ORG tracks (its own `nonprofit_grants`), never
 * from the catalog; the name is kept so existing ports and fixtures still compile.
 */
export interface CorpusKeyRow {
  applicationUrl: string | null;
  additionalInfoUrl: string | null;
  title: string;
  funderName: string;
}

/** Build the known-key set (URL keys + title|funder keys) from corpus rows. */
export function buildCorpusKeySet(rows: readonly CorpusKeyRow[]): Set<string> {
  const keys = new Set<string>();
  for (const row of rows) {
    for (const url of [row.applicationUrl, row.additionalInfoUrl]) {
      if (typeof url === 'string' && url.trim().length > 0) {
        const key = normalizeUrlKey(url);
        if (key) keys.add(key);
      }
    }
    if (row.title.trim().length > 0 && row.funderName.trim().length > 0) {
      keys.add(titleFunderKey(row.title, row.funderName));
    }
  }
  return keys;
}

/** True when the display deadline parses to a date already in the past. */
export function deadlineLooksPast(deadline: string, now: Date): boolean {
  const parsed = Date.parse(deadline);
  if (!Number.isFinite(parsed)) return false;
  const grace = 24 * 60 * 60 * 1000;
  return parsed < now.getTime() - grace;
}

/** What verification returns: surviving rows plus the honest drop counts. */
export interface LiveScanVerification {
  verified: VerifiedLiveScanRow[];
  droppedUncited: number;
  droppedStale: number;
}

/**
 * Row-level cite-or-strip: a candidate survives ONLY when its URL normalizes
 * AND its host appears among the web-search citations AND its deadline is not
 * already past. Each survivor carries its `web` citation. Order preserved;
 * result bounded to MAX_SCAN_ROWS.
 */
export function verifyLiveScanCandidates(
  candidates: readonly LiveScanCandidate[],
  citationUrls: readonly string[],
  now: Date,
): LiveScanVerification {
  const citedHosts = new Set<string>();
  for (const url of citationUrls) {
    const parsed = parseUrl(url);
    if (parsed) citedHosts.add(normalizeHost(parsed.hostname));
  }

  const verified: VerifiedLiveScanRow[] = [];
  let droppedUncited = 0;
  let droppedStale = 0;
  const seen = new Set<string>();

  for (const candidate of candidates) {
    const urlKey = normalizeUrlKey(candidate.applicationUrl);
    const url = parseUrl(candidate.applicationUrl);
    if (!urlKey || !url || !citedHosts.has(normalizeHost(url.hostname))) {
      droppedUncited += 1;
      continue;
    }
    if (deadlineLooksPast(candidate.deadline, now)) {
      droppedStale += 1;
      continue;
    }
    if (seen.has(urlKey)) continue;
    seen.add(urlKey);
    verified.push({
      ...candidate,
      urlKey,
      titleFunderKey: titleFunderKey(candidate.title, candidate.funderName),
      webCitation: {
        kind: 'web',
        sourceId: boundText(urlKey, SOURCE_ID_MAX),
        url: url.toString(),
        title: boundText(`${candidate.title} (${candidate.funderName})`, TITLE_MAX),
      },
    });
    if (verified.length >= MAX_SCAN_ROWS) break;
  }
  return { verified, droppedUncited, droppedStale };
}

/** Split verified rows into fresh (not in corpus) vs already-tracked. */
export function splitKnownRows(
  verified: readonly VerifiedLiveScanRow[],
  knownKeys: ReadonlySet<string>,
): { fresh: VerifiedLiveScanRow[]; knownCount: number } {
  const fresh: VerifiedLiveScanRow[] = [];
  let knownCount = 0;
  for (const row of verified) {
    if (knownKeys.has(row.urlKey) || knownKeys.has(row.titleFunderKey)) {
      knownCount += 1;
    } else {
      fresh.push(row);
    }
  }
  return { fresh, knownCount };
}

/** Input to the block composer. */
export interface LiveScanBlockInput {
  orgLabel: string;
  rows: readonly VerifiedLiveScanRow[];
  knownCount: number;
  droppedUncited: number;
  droppedStale: number;
}

/** Compose the ordered blocks: intro prose, the results table, the honesty callout. */
export function composeLiveScanBlocks(input: LiveScanBlockInput): PhilV3Block[] {
  const { orgLabel, rows, knownCount, droppedUncited, droppedStale } = input;
  const noun = rows.length === 1 ? 'opportunity' : 'opportunities';
  const blocks: PhilV3Block[] = [
    {
      kind: 'prose',
      markdown:
        `**Live web scan** for ${orgLabel}: ${rows.length} currently open funding ${noun} ` +
        'found on the public web and not yet in your tracked opportunity list.',
    },
    {
      kind: 'table',
      caption: 'Live grant matches (web-verified)',
      columns: ['Opportunity', 'Funder', 'Deadline', 'Why it may fit'],
      rows: rows.map((row) => [row.title, row.funderName, row.deadline, row.whyFit]),
      citations: rows.map((row) => row.webCitation),
    },
    {
      kind: 'callout',
      tone: 'info',
      title: 'Verify before you commit',
      body:
        'Deadlines were pulled live from the web this turn; each row cites its source page, and ' +
        'you should confirm the deadline there before planning an application. ' +
        `Excluded from this list: ${knownCount} already tracked in your workspace, ` +
        `${droppedUncited} without a verifiable source page, ${droppedStale} already closed.`,
    },
  ];
  return blocks;
}

/** Bounded user-visible text (no raw domains or URLs; links live in citations). */
export function renderLiveScanText(rows: readonly VerifiedLiveScanRow[], orgLabel: string): string {
  const noun = rows.length === 1 ? 'opportunity' : 'opportunities';
  const header = `Live web scan: ${rows.length} open funding ${noun} for ${orgLabel} that are not yet in your tracked list.`;
  const lines = rows.map((row, index) =>
    `${index + 1}. ${row.title} (${row.funderName}), deadline ${row.deadline}. ${row.whyFit}`.trim(),
  );
  return [header, ...lines].join('\n');
}

/** Abstain / edge copy. Names no domain, URL, or email. */
export const LIVE_SCAN_ABSTAIN_NO_LEDGER =
  'I cannot scan the web for grants yet because your workspace does not describe your ' +
  'work. Say "set up my mission profile" and tell me in a sentence what your ' +
  'organization does; I will draft the profile for your approval and scan from it.';
export const LIVE_SCAN_ABSTAIN_SEARCH_FAILED =
  'The live web scan is unavailable right now. Your tracked opportunities are still searchable: ' +
  'ask me to find grants that fit your organization.';
export const LIVE_SCAN_ABSTAIN_NOTHING_VERIFIED =
  'The live scan came back without any open opportunity I could verify against a source page, ' +
  'so I am not going to show unverified results. Try a narrower ask (for example "scan the web ' +
  'for youth workforce grants in California").';

/** Completed copy for the all-already-tracked outcome (still a useful answer). */
export function renderAllKnownText(count: number): string {
  const noun = count === 1 ? 'opportunity' : 'opportunities';
  return (
    `The live scan verified ${count} open ${noun}, and every one of them is already in your ` +
    'tracked opportunity list. Ask me to "find grants that fit us" to rank what is already tracked.'
  );
}
