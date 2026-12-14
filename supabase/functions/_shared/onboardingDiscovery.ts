/// <reference no-default-lib="true" />
/// <reference lib="deno.ns" />
/// <reference lib="esnext" />
/// <reference lib="dom" />

/**
 * Pre-auth onboarding discovery: read a nonprofit's own public website and pull
 * out the people it names (a first-stage staff roster the "who are you?" step can
 * offer) plus a brand accent color. Extraction is FACTUAL — a person is kept only
 * when both a name and a title actually appear in the fetched page text — so the
 * roster is grounded in the org's real site, not invented. The IRS 990 Part VII
 * roster is a separate, authoritative source to layer on later.
 *
 * Pure helpers (candidatePages / stripHtml / buildDiscoveryPrompt /
 * parseDiscoveryResult) are unit-tested; discoverOrgFromWeb does the fetch + LLM.
 *
 * SSRF: `websiteUrl` reaches this module from an anonymous request body
 * (onboarding-orchestrate runs verify_jwt = false), so every fetch here is
 * attacker-directed by construction. Candidates are screened against the shared
 * SSRF guard before the list is built, and the fetch itself goes through
 * fetchGuardedRedirects so each redirect hop is re-validated.
 */

import {
  DEFAULT_SOVEREIGN_ROUTER_MODEL,
  hasSovereignAiEnv,
  sovereignChatCompletion,
} from './sovereignAiTransport.ts';
import { fetchGuardedRedirects, isPublicHttpUrl } from './ssrfGuard.ts';

/**
 * Narrow fetch signature the crawl accepts. Kept narrower than the global
 * `fetch` type so `fetchGuardedRedirects` (a `(url: string, init?) => ...`) is
 * assignable under strictFunctionTypes, and so tests can inject a stub. Mirrors
 * `GuardedFetch` in grant-990pf-backfill/lib/irsIndex.ts.
 */
export type GuardedFetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface DiscoveredPerson {
  name: string;
  title: string;
  /**
   * Provenance of the roster entry. Absent on legacy website-only rows; set to
   * 'irs_990' for authoritative Form 990 Part VII officers merged in by the
   * onboarding orchestrator, and 'website' for best-effort site discovery.
   */
  source?: 'irs_990' | 'website';
}

export interface OrgDiscovery {
  people: DiscoveredPerson[];
  brandColor: string | null;
}

const TEAM_PATHS = [
  '',
  '/about',
  '/team',
  '/about-us',
  '/our-team',
  '/leadership',
  '/staff',
  '/people',
  '/who-we-are',
];

/**
 * Candidate pages most likely to name an org's people, homepage first.
 *
 * `u.origin` preserves the caller's scheme, host and port verbatim, and the
 * caller here is anonymous, so the origin is SSRF-screened before any candidate
 * is built. A private, loopback, link-local or cloud-metadata target therefore
 * yields no candidates at all and the crawl never issues the request. Redirect
 * hops are re-validated separately, at the fetch site.
 */
export function candidatePages(websiteUrl: string): string[] {
  try {
    const u = new URL(websiteUrl.startsWith('http') ? websiteUrl : `https://${websiteUrl}`);
    if (!isPublicHttpUrl(u.origin)) return [];
    return TEAM_PATHS.map((p) => `${u.origin}${p}`);
  } catch {
    return [];
  }
}

/** Strip tags/scripts/styles to collapsed plain text. */
export function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(nbsp|amp|lt|gt|quot|apos|#39|#x27);/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The extraction prompt. Instructs grounded, no-invention JSON output. */
export function buildDiscoveryPrompt(orgName: string, pageText: string): string {
  return [
    `You extract FACTUAL data from a nonprofit's own website text. Never invent anyone.`,
    `Return ONLY JSON: {"people":[{"name":"Full Name","title":"Their role"}],"brand_color":"#RRGGBB or null"}.`,
    `Include a person ONLY if BOTH their full name AND a clear staff/leadership title appear in the text.`,
    `Skip donors, grant funders, partner orgs, and quoted community members. Leadership first, max 12 people.`,
    `brand_color: the org's primary brand color as a 6-digit hex if clearly evident, else null.`,
    `Organization: ${orgName}`,
    `Website text:`,
    pageText.slice(0, 14000),
  ].join('\n');
}

function extractJson(text: string): string {
  const t = text.trim();
  if (t.startsWith('{')) return t;
  const m = t.match(/\{[\s\S]*\}/);
  return m ? m[0] : '{}';
}

function cleanStr(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}

function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim());
}

/** Parse the LLM JSON into a clean, de-duplicated, bounded roster + brand color. */
export function parseDiscoveryResult(jsonText: string): OrgDiscovery {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(extractJson(jsonText));
  } catch {
    return { people: [], brandColor: null };
  }
  const peopleRaw = Array.isArray(raw.people) ? (raw.people as unknown[]) : [];
  const seen = new Set<string>();
  const people: DiscoveredPerson[] = [];
  for (const p of peopleRaw) {
    const rec = p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
    const name = cleanStr(rec.name, 80);
    const title = cleanStr(rec.title, 100);
    if (!name || !title) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    people.push({ name, title });
    if (people.length >= 12) break;
  }
  const brandColor = isHexColor(raw.brand_color) ? String(raw.brand_color).toLowerCase() : null;
  return { people, brandColor };
}

async function defaultSovereignDiscovery(prompt: string, key: string): Promise<string> {
  const res = await sovereignChatCompletion({
    messages: [{ role: 'user', content: prompt }],
    modelId: DEFAULT_SOVEREIGN_ROUTER_MODEL,
    temperature: 0.1,
    maxOutputTokens: 1024,
    jsonMode: true,
    apiKey: key || undefined,
  });
  return res.text || '{}';
}

/**
 * Fetch a few likely pages and extract people + brand color. Best-effort: any
 * failure (no site, unreachable page, blocked host, LLM error) returns an empty
 * result rather than throwing, so the onboarding never blocks on discovery.
 * fetchImpl/callGemini are injectable for tests.
 *
 * The default fetch is fetchGuardedRedirects, NOT the global fetch. A plain
 * `redirect: 'follow'` only checks the first URL, so a public page could 30x to
 * 169.254.169.254 or any internal host and the crawl would follow it, then hand
 * the body to the LLM and return a summary to an anonymous caller.
 */
export async function discoverOrgFromWeb(input: {
  orgName: string;
  websiteUrl: string | null;
  geminiKey: string;
  fetchImpl?: GuardedFetch;
  callGemini?: (prompt: string) => Promise<string>;
}): Promise<OrgDiscovery> {
  if (!input.websiteUrl) return { people: [], brandColor: null };
  const f = input.fetchImpl ?? fetchGuardedRedirects;
  const pages = candidatePages(input.websiteUrl).slice(0, 4);

  let text = '';
  for (const url of pages) {
    if (text.length > 14000) break;
    try {
      const resp = await f(url, { signal: AbortSignal.timeout(2500) });
      if (resp.ok) text += ' ' + stripHtml(await resp.text());
    } catch {
      /* skip unreachable or SSRF-blocked page */
    }
  }
  if (!text.trim() || (!input.geminiKey && !input.callGemini && !hasSovereignAiEnv())) {
    return { people: [], brandColor: null };
  }

  try {
    const prompt = buildDiscoveryPrompt(input.orgName, text);
    const raw = input.callGemini
      ? await input.callGemini(prompt)
      : await defaultSovereignDiscovery(prompt, input.geminiKey);
    return parseDiscoveryResult(raw);
  } catch {
    return { people: [], brandColor: null };
  }
}
