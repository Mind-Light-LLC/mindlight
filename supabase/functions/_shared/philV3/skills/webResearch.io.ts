/**
 * Phil live web-research typed io + pure helpers (Edge / Deno runtime).
 *
 * The PUBLIC-WEB research seam: the counterpart of `sectorKnowledge.io.ts`, but
 * for the open web instead of the curated sector corpus. It lets the aware ReAct
 * loop discover funders, RFPs, deadlines, and current public facts it cannot find
 * inside the org workspace or the curated corpora. Per the `<skill>.io.ts` pattern
 * this module is PURE: no I/O, no provider, no DB, no `any`. It declares:
 *   - the web-source hit shape (`WebSourceHit`),
 *   - the injectable port interface (`PhilWebResearchPort`) and its args, so tests
 *     inject fakes and the real impl (an Anthropic-native web-tool call) lives in
 *     `phil/lib/webResearchPort.ts` (the house port split), and
 *   - the caps (the single edit point) and the pure snippet / clamp helpers.
 *
 * EVIDENCE POSTURE. A hit in this module is just a page: title, url, snippet. It is
 * not an organization row. The read tool (`webResearchTool.ts`) mints a `web`
 * citation from a real https url so a sentence can cite `[web:<sourceId>]` and
 * cite-or-strip can resolve it to the page fetched this turn. A hit with no usable
 * url stays uncited. That citation does not make the page an org record.
 *
 * FAIL-SOFT BY CONTRACT: any failure (network, provider, shape) returns `[]`, NEVER
 * throws into the turn; live research is an enrichment, so its absence degrades
 * quality, not availability.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

// ─── Caps (the single edit point) ────────────────────────────────────────────

/** Bounds that keep web research bounded regardless of how much the web returns. */
export const WEB_RESEARCH_CAPS = {
  /** Max web hits one research call returns to the model. */
  topK: 5,
  /** Hard ceiling on any requested k (the port also clamps). */
  topKMax: 8,
  /** Snippet truncation length for any web finding line. */
  snippetMax: 400,
  /** Bound on the query text the port forwards to the provider. */
  queryMax: 500,
} as const;

// ─── Hit shape + the injectable port ─────────────────────────────────────────

/**
 * One retrieved public-web finding. `title` and `url` locate the source; `snippet`
 * is the bounded, one-thought finding the research pass extracted from it. There is
 * NO score and NO typed citation: a web finding is coarse framing, never a
 * row-addressable org claim.
 */
export interface WebSourceHit {
  /** Human title of the page or result (e.g. 'MacArthur Foundation - Grants'). */
  title: string;
  /** The source url (https). Empty is dropped by the port before it returns. */
  url: string;
  /** The bounded one-thought finding drawn from the source. */
  snippet: string;
  /** Optional publisher / site name when the pass surfaced one (e.g. 'macfound.org'). */
  publisher?: string;
}

/** Args to the web-research port's read. PUBLIC web: no nonprofit scope. */
export interface WebResearchArgs {
  /** The plain-language research question (a funder search, an RFP lookup, a deadline). */
  query: string;
  /** Requested finding count; clamped into [1, WEB_RESEARCH_CAPS.topKMax]. */
  k: number;
}

/**
 * The live web-research seam. FAIL-SOFT BY CONTRACT: any failure (network, provider,
 * shape) returns `[]`, NEVER throws into the turn; live research is an enrichment, so
 * its absence degrades quality, not availability. Bounded.
 */
export interface PhilWebResearchPort {
  research(args: WebResearchArgs): Promise<WebSourceHit[]>;
}

// ─── Pure helpers ────────────────────────────────────────────────────────────

/** Bound a web snippet to the context cap without an ellipsis character. Pure. */
export function boundWebSnippet(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed.length > WEB_RESEARCH_CAPS.snippetMax
    ? trimmed.slice(0, WEB_RESEARCH_CAPS.snippetMax)
    : trimmed;
}

/** Bound the query the port forwards. Pure. */
export function boundWebQuery(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed.length > WEB_RESEARCH_CAPS.queryMax
    ? trimmed.slice(0, WEB_RESEARCH_CAPS.queryMax)
    : trimmed;
}

/** Clamp the requested k into `[1, WEB_RESEARCH_CAPS.topKMax]`; non-finite falls back to the default. Pure. */
export function clampWebTopK(requested: number | undefined): number {
  if (requested === undefined || !Number.isFinite(requested)) return WEB_RESEARCH_CAPS.topK;
  const floored = Math.floor(requested);
  if (floored < 1) return 1;
  if (floored > WEB_RESEARCH_CAPS.topKMax) return WEB_RESEARCH_CAPS.topKMax;
  return floored;
}

/**
 * Accept a candidate source url only when it is a well-formed http(s) URL. Pure;
 * never throws. Returns the normalized href, or '' when the value is unusable, so
 * the port drops a finding whose url cannot be shown to the user.
 */
export function normalizeWebUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (trimmed.length === 0) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

/** The publisher/site tag a web finding is labelled with (the url host), or ''. Pure. */
export function webPublisherFromUrl(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return '';
  }
}
