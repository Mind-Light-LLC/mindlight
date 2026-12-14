/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

/**
 * Resolve a nonprofit's own canonical website from its registry identity
 * (name + city/state + EIN) when no website is on file.
 *
 * Why this exists: the IRS Business Master File has no website column, so an
 * org picked from the registry arrives with `website_url: null`. Every
 * downstream enricher (program extraction, roster discovery, Phil grounding)
 * short-circuits on a null site, so the whole build step reports "nothing
 * found" for the majority of the 1.9M orgs in the BMF mirror.
 *
 * The hard part is NOT finding a URL - a grounded model returns one every time.
 * It is refusing the two ways that URL is usually wrong:
 *
 *   1. A DIRECTORY page about the org (GuideStar, ProPublica, Charity
 *      Navigator, Facebook, a state registry). Rejected by domain denylist.
 *   2. A DIFFERENT org with a similar name ("Lots of Love Learning Center" for
 *      "Lol Lots Of Love"). Rejected by fetching the page and requiring the
 *      org's distinctive name tokens to actually appear in it.
 *
 * A guess that survives both checks is returned with `verified: true`. A guess
 * that cannot be fetched is returned with `verified: false` and a low
 * confidence so callers can show it as a suggestion rather than a fact, or
 * discard it. Never throws: an unresolvable org returns a null url.
 */

import { sovereignGroundedWebSearch } from './sovereignWebSearch.ts';
import { fetchGuardedRedirects, isPublicHttpUrl } from './ssrfGuard.ts';

export interface ResolveOrgWebsiteInput {
  orgName: string;
  city?: string | null;
  state?: string | null;
  ein?: string | null;
  /** Injectable for tests. Defaults to the SSRF-guarded fetch. */
  fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>;
  /** Injectable for tests. Defaults to the grounded AWS sovereign web search. */
  searchImpl?: (prompt: string) => Promise<{ text: string; urls: string[] }>;
}

export interface ResolveOrgWebsiteResult {
  websiteUrl: string | null;
  /** True only when the page was fetched AND its content matched the org. */
  verified: boolean;
  /** 0 to 1. >=0.7 means fetched and name-matched. */
  confidence: number;
  /** Machine-readable outcome, for telemetry and honest UI copy. */
  reason:
    | 'verified'
    | 'unverified_candidate'
    | 'no_candidate'
    | 'all_candidates_rejected'
    | 'search_unavailable';
}

/**
 * Hosts that describe nonprofits but are never a nonprofit's OWN site. A hit
 * here is the single most common failure mode of a grounded lookup, because
 * these pages rank far above a small org's actual homepage.
 */
const DIRECTORY_HOSTS = [
  'guidestar.org',
  'candid.org',
  'propublica.org',
  'charitynavigator.org',
  'irs.gov',
  'taxexemptworld.com',
  'causeiq.com',
  'nonprofitfacts.com',
  'opencorporates.com',
  'bizapedia.com',
  'melissa.com',
  'zoominfo.com',
  'dnb.com',
  'greatnonprofits.org',
  'charitycheck101.org',
  'nccs.urban.org',
  '990finder.foundationcenter.org',
  'projects.propublica.org',
  'idealist.org',
  'volunteermatch.org',
  'givebutter.com',
  'gofundme.com',
  'donorbox.org',
  'classy.org',
  'facebook.com',
  'instagram.com',
  'linkedin.com',
  'twitter.com',
  'x.com',
  'youtube.com',
  'tiktok.com',
  'wikipedia.org',
  'yelp.com',
  'mapquest.com',
  'google.com',
  'bing.com',
];

/** Words that carry no identifying signal when matching a name to a page. */
const NAME_STOPWORDS = new Set([
  'the',
  'of',
  'and',
  'for',
  'inc',
  'incorporated',
  'llc',
  'corp',
  'corporation',
  'foundation',
  'fund',
  'trust',
  'association',
  'society',
  'organization',
  'organisation',
  'nonprofit',
  'non',
  'profit',
  'charity',
  'charities',
  'group',
  'center',
  'centre',
  'institute',
  'services',
  'service',
  'usa',
  'us',
  'america',
  'american',
  'national',
  'international',
  'co',
  'company',
  'ltd',
]);

/** Lowercase host with a leading `www.` removed. */
export function hostOf(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`);
    return u.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** True when the URL points at a directory/social host rather than an org's own site. */
export function isDirectoryUrl(rawUrl: string): boolean {
  const host = hostOf(rawUrl);
  if (!host) return true;
  return DIRECTORY_HOSTS.some((d) => host === d || host.endsWith(`.${d}`));
}

/**
 * Distinctive lowercase tokens from an org name, with generic nonprofit filler
 * dropped. "Lol Lots Of Love, Inc." -> ["lol", "lots", "love"].
 */
export function nameTokens(orgName: string): string[] {
  return orgName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !NAME_STOPWORDS.has(t));
}

/** Collapse HTML to comparable plain text. */
function pageText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** Whole-word presence, so "love" does not match "lovely" or "beloved". */
function hasWord(text: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:[^a-z0-9]|$)`).test(text);
}

/**
 * How many distinctive tokens a page must contain to count as this org's.
 *
 * Short names get NO slack: "Lol Lots Of Love" has three distinctive tokens,
 * and a page about "Lots of Love Learning Center" hits two of them. Requiring
 * all three is what separates the real org from a same-sounding stranger.
 * Longer names allow a small shortfall, since sites often shorten themselves.
 */
function requiredHits(tokenCount: number): number {
  return tokenCount <= 4 ? tokenCount : Math.ceil(tokenCount * 0.8);
}

/**
 * Does this page belong to this org? Requires the org's distinctive name
 * tokens to appear as whole words in the page text, or the domain itself to
 * spell the whole name (a site whose domain is the org name but whose homepage
 * is one big image still counts).
 *
 * Deliberately strict: a false positive here grounds Phil, the program
 * extraction, and the org's whole workspace on a stranger's website, which is
 * far worse than finding nothing and saying so.
 */
export function pageMatchesOrg(orgName: string, url: string, html: string): boolean {
  const tokens = nameTokens(orgName);
  if (tokens.length === 0) return false;

  const domainSlug = (hostOf(url) ?? '').replace(/[^a-z0-9]/g, '');
  if (domainSlug && tokens.every((t) => domainSlug.includes(t))) return true;

  const text = pageText(html);
  if (!text) return false;
  const textHits = tokens.filter((t) => hasWord(text, t)).length;
  return textHits >= requiredHits(tokens.length);
}

function buildPrompt(input: {
  orgName: string;
  city?: string | null;
  state?: string | null;
  ein?: string | null;
}): string {
  const where = [input.city, input.state].filter(Boolean).join(', ');
  return [
    `Find the OFFICIAL website owned and operated by this US nonprofit organization.`,
    ``,
    `Organization: ${input.orgName}`,
    where ? `Location: ${where}` : '',
    input.ein ? `EIN: ${input.ein}` : '',
    ``,
    `Rules:`,
    `- Return the organization's OWN website only.`,
    `- Do NOT return a directory or profile page about them (GuideStar, Candid,`,
    `  ProPublica, Charity Navigator, CauseIQ, the IRS, a state registry).`,
    `- Do NOT return a social media page, a fundraising platform page, or a news article.`,
    `- Do NOT return a DIFFERENT organization with a similar name. Small nonprofits`,
    `  frequently have no website at all. If you are not confident this exact`,
    `  organization in this exact location has its own site, return null.`,
    ``,
    `Return ONLY JSON: {"website_url": "https://example.org" or null, "reasoning": "one sentence"}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function parseUrlFromJson(text: string): string | null {
  const trimmed = text.trim();
  const source = trimmed.startsWith('{') ? trimmed : (trimmed.match(/\{[\s\S]*\}/)?.[0] ?? '');
  if (!source) return null;
  try {
    const parsed = JSON.parse(source) as Record<string, unknown>;
    const url = parsed.website_url;
    return typeof url === 'string' && url.trim().startsWith('http') ? url.trim() : null;
  } catch {
    return null;
  }
}

async function defaultSearch(prompt: string): Promise<{ text: string; urls: string[] }> {
  const result = await sovereignGroundedWebSearch({ userText: prompt, temperature: 0, json: true });
  return {
    text: result.text ?? '',
    urls: result.citations.map((c) => c.url).filter((u) => typeof u === 'string' && !!u),
  };
}

async function defaultFetch(url: string): Promise<Response> {
  return fetchGuardedRedirects(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
    signal: AbortSignal.timeout(6000),
  });
}

/** Ordered, de-duplicated candidate list: the model's pick first, then citations. */
function candidateUrls(modelPick: string | null, citationUrls: string[]): string[] {
  const out: string[] = [];
  const seenHosts = new Set<string>();
  for (const raw of [modelPick, ...citationUrls]) {
    if (!raw) continue;
    if (!isPublicHttpUrl(raw)) continue;
    if (isDirectoryUrl(raw)) continue;
    const host = hostOf(raw);
    if (!host || seenHosts.has(host)) continue;
    seenHosts.add(host);
    // Normalize to the origin: we want the org's site, not the deep page a
    // search engine happened to surface.
    try {
      out.push(new URL(raw).origin);
    } catch {
      continue;
    }
    if (out.length >= 4) break;
  }
  return out;
}

/**
 * Resolve an org's own website. Best-effort and non-throwing: any failure
 * (no API key, no search result, every candidate rejected) returns a null url
 * with a reason, so onboarding never blocks or lies about what it found.
 */
export async function resolveOrgWebsite(
  input: ResolveOrgWebsiteInput,
): Promise<ResolveOrgWebsiteResult> {
  const orgName = input.orgName?.trim() ?? '';
  if (!orgName) {
    return { websiteUrl: null, verified: false, confidence: 0, reason: 'no_candidate' };
  }

  const search = input.searchImpl ?? defaultSearch;
  const doFetch = input.fetchImpl ?? defaultFetch;

  let searched: { text: string; urls: string[] };
  try {
    searched = await search(buildPrompt(input));
  } catch {
    return { websiteUrl: null, verified: false, confidence: 0, reason: 'search_unavailable' };
  }

  const candidates = candidateUrls(parseUrlFromJson(searched.text), searched.urls);
  if (candidates.length === 0) {
    return { websiteUrl: null, verified: false, confidence: 0, reason: 'no_candidate' };
  }

  // Fetch each candidate and keep the first that actually looks like this org.
  let firstReachable: string | null = null;
  for (const url of candidates) {
    try {
      const res = await doFetch(url);
      if (!res.ok) continue;
      const html = await res.text();
      firstReachable ??= url;
      if (pageMatchesOrg(orgName, url, html)) {
        return { websiteUrl: url, verified: true, confidence: 0.9, reason: 'verified' };
      }
    } catch {
      /* unreachable candidate: try the next one */
    }
  }

  if (firstReachable) {
    // Reachable but the page never names the org. Far more likely to be a
    // different organization than a match, so do not hand it downstream.
    return {
      websiteUrl: null,
      verified: false,
      confidence: 0,
      reason: 'all_candidates_rejected',
    };
  }

  // Nothing could be fetched (network, bot wall, dead host). The model's pick
  // survived the directory filter, so surface it as an unverified suggestion.
  return {
    websiteUrl: candidates[0],
    verified: false,
    confidence: 0.35,
    reason: 'unverified_candidate',
  };
}
