/**
 * Phil read-only page-browse typed io + pure helpers (Edge / Deno runtime).
 *
 * The COMPUTER-USE (read-only) seam: the type surface for Phil's ability to open a
 * public URL in a real headless browser and READ what it renders, for pages a plain
 * fetch cannot (JavaScript funder portals, RFP viewers, dashboards). The actual
 * browser runs in the self-hosted Node service `api/phil-browse.js`; the real port
 * (`phil/lib/browsePort.ts`) is a thin authenticated client of it. Per the
 * `<skill>.io.ts` pattern this module is PURE: no I/O, no provider, no DB, no `any`.
 *
 * READ-ONLY AND COARSE BY CONTRACT. The browse capability only READS a page (title +
 * visible text). It never clicks, types, submits a form, or takes any action - the
 * browser analog of Phil's stage-not-execute invariant, enforced end-to-end (the Node
 * service exposes navigation + extraction only). A page read is not org data and not a
 * curated corpus chunk, so it enters the turn retrieval set as COARSE framing
 * (`citation: null`); the closed typed-citation set and the evidence contract are
 * untouched, and org / curated evidence always outranks a page read.
 *
 * FAIL-SOFT BY CONTRACT: any failure (auth, network, unreadable page, blocked host)
 * returns `null`, NEVER throws into the turn.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

/** Bounds that keep a page read bounded regardless of page size. */
export const BROWSE_CAPS = {
  /** Truncation length for the visible-text excerpt returned to the model. */
  textMax: 1_200,
  /** Bound on the url the port forwards to the browser service. */
  urlMax: 2_048,
} as const;

/** The bounded result of one read-only page read. */
export interface BrowseResult {
  /** The final url after any redirects (what the model should attribute). */
  finalUrl: string;
  /** The page title, or '' when the page had none. */
  title: string;
  /** The bounded visible-text excerpt drawn from the page body. */
  text: string;
}

/**
 * The read-only browse seam. FAIL-SOFT BY CONTRACT: any failure returns `null`,
 * NEVER throws; the browser is an enrichment, so its absence degrades quality, not
 * availability. `null` also covers a disabled / unconfigured service.
 */
export interface PhilBrowsePort {
  browse(url: string): Promise<BrowseResult | null>;
}

/** Bound the visible-text excerpt to the context cap without an ellipsis character. Pure. */
export function boundBrowseText(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed.length > BROWSE_CAPS.textMax ? trimmed.slice(0, BROWSE_CAPS.textMax) : trimmed;
}
