/**
 * Bounded public-site fetch + text extraction for Phil "import programs/campaigns from website".
 * Does not execute writes - used by preview; execute path uses extracted items only.
 */

import { sovereignGenerateJson } from './sovereignGenerateJson.ts';
import { fenceUntrusted, PROVENANCE_DIRECTIVE } from './philV3/provenance.ts';
import { fetchGuardedRedirects, isPublicHttpUrl } from './ssrfGuard.ts';
// Single-pass entity decode. The ordering guarantee below depends on its
// single-pass property; see htmlEntities.ts for why.
import { decodeHtmlEntitiesOnce } from './htmlEntities.ts';

const MAX_PAGES = 10;
const MAX_CHARS_PER_PAGE = 12000;
const MAX_CORPUS_CHARS = 28000;
/** When summed page text is below this, enqueue common program pages (same-site, bounded). */
export const MIN_IMPORT_CORPUS_CHARS = 1200;
const FALLBACK_PROGRAM_PATHS = [
  '/programs',
  '/program',
  '/our-programs',
  '/what-we-do',
  '/whatwedo',
  '/our-work',
  '/services',
  '/initiatives',
];
const FETCH_TIMEOUT_MS = 12_000;
/** Bound the HTML body read so a hostile page cannot exhaust worker memory. */
const MAX_HTML_BYTES = 2_000_000;
const UA = 'MindLightPhilSiteBot/1.0 (+https://mindlight.studio)';

export type SiteImportProgramDraft = {
  name: string;
  description: string | null;
  evidence: string | null;
  confidence: number;
};

export type SiteImportCampaignDraft = {
  name: string;
  description: string | null;
  goalHint: number | null;
  endDateHint: string | null;
  evidence: string | null;
  confidence: number;
};

export type SiteImportAmbiguous = {
  title: string;
  lean: 'program' | 'campaign';
  reason: string;
};

export type SiteImportExtraction = {
  programs: SiteImportProgramDraft[];
  campaigns: SiteImportCampaignDraft[];
  ambiguous: SiteImportAmbiguous[];
};

export function tryNormalizePublicSiteUrl(raw: string): string | null {
  const u = normalizeStartUrl(raw);
  return u ? u.toString() : null;
}

/** Prefer nonprofit "Programs / what we do" pages when ordering crawl (same-site only). */
export function scoreUrlForProgramPageLikelihood(urlStr: string): number {
  try {
    const u = new URL(urlStr);
    const p = u.pathname.toLowerCase() || '/';
    let s = 0;
    const hints: RegExp[] = [
      /\/programs?\/?$/i,
      /\/programs?\//i,
      /\/our-programs/i,
      /\/what-we-do/i,
      /\/whatwedo/i,
      /\/work-we-do/i,
      /\/services?\/?$/i,
      /\/our-work/i,
      /\/initiatives?\/?$/i,
      /\/impact/i,
      /\/mission/i,
    ];
    for (const re of hints) {
      if (re.test(p)) s += 18;
    }
    if (p.includes('program')) s += 10;
    if (p.includes('service')) s += 5;
    if (p.includes('initiative')) s += 5;
    if (p === '/' || p === '') s += 4;
    if (
      /blog|news\/|press|\/events?\/|donate|volunteer|careers?|shop|cart|privacy|terms|login|wp-admin|feed|rss/i.test(
        p,
      )
    ) {
      s -= 12;
    }
    return s;
  } catch {
    return 0;
  }
}

function normalizeStartUrl(raw: string): URL | null {
  try {
    const t = raw.trim();
    if (!t) return null;
    const withProto = /^https?:\/\//i.test(t) ? t : `https://${t}`;
    const u = new URL(withProto);
    // Comprehensive SSRF guard: scheme + public-host/IP-literal check
    // (loopback, RFC1918, link-local incl. 169.254.169.254, IPv6 ULA, etc.).
    if (!isPublicHttpUrl(u.toString())) return null;
    return u;
  } catch {
    return null;
  }
}

/**
 * Extract readable text from a crawled page.
 *
 * ORDER IS THE SECURITY PROPERTY HERE, not a style preference.
 *
 * This function previously stripped tags FIRST and decoded entities SECOND. A crawled
 * page containing `&lt;/system&gt;` has nothing for the tag-strip regex to match, so it
 * passed through untouched and the decode step then turned it into a live `</system>`
 * sequence in text that goes on to be spliced into an LLM prompt. The page controlled a
 * delimiter. `nonprofit-enrichment-worker/index.ts` (`stripHtml`) never had this bug
 * because it never decodes at all, so tag-stripping is its last structural step.
 *
 * The order is now: remove script/style, DECODE, strip tags, then neutralize whatever
 * angle brackets survive. Decoding before the strip means `&lt;/system&gt;` becomes a
 * well-formed tag and is removed by the strip. The final `[<>]` pass covers the
 * unbalanced case (`&lt;system` with no closing entity), which the tag regex cannot
 * match because it requires a `>`. The invariant the tests pin: NO entity in the source
 * can produce an angle bracket in the output. That is strictly stronger than the
 * enrichment worker's guarantee and matches its ordering property.
 *
 * The cost is that a literal `<` in prose (`donations < $500`) becomes a space. That is
 * an acceptable trade for text whose only consumer is a model prompt.
 */
export function stripHtmlToText(html: string): string {
  const noScript = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');
  const decoded = decodeHtmlEntitiesOnce(noScript);
  const text = decoded
    .replace(/<\/(p|div|br|li|h1|h2|h3|h4|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    // Nothing decodes after this point. Any bracket still standing came from an
    // unbalanced payload, so it is neutralized rather than left to act as a delimiter.
    .replace(/[<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > MAX_CHARS_PER_PAGE ? text.slice(0, MAX_CHARS_PER_PAGE) : text;
}

/**
 * Guarded page fetch shared by every crawl site. Uses fetchGuardedRedirects so
 * each redirect hop is re-validated against the SSRF guard (plain
 * `redirect: 'follow'` only checks the first URL - a public page could 30x to
 * 169.254.169.254 or an internal host), and bounds the body read to
 * MAX_HTML_BYTES. Returns null for non-HTML, failed, or blocked responses.
 */
async function fetchHtmlBounded(url: string): Promise<string | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchGuardedRedirects(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml' },
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    const declaredLength = Number(res.headers.get('content-length') || '0');
    if (declaredLength > MAX_HTML_BYTES) {
      await res.body?.cancel().catch(() => {});
      return null;
    }
    if (!res.body) return await res.text();
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (received < MAX_HTML_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
    }
    if (received >= MAX_HTML_BYTES) await reader.cancel().catch(() => {});
    const buf = new Uint8Array(Math.min(received, MAX_HTML_BYTES));
    let offset = 0;
    for (const chunk of chunks) {
      const take = Math.min(chunk.byteLength, buf.length - offset);
      buf.set(take === chunk.byteLength ? chunk : chunk.subarray(0, take), offset);
      offset += take;
      if (offset >= buf.length) break;
    }
    return new TextDecoder().decode(buf);
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function fetchPage(url: string): Promise<{ url: string; text: string } | null> {
  const html = await fetchHtmlBounded(url);
  if (html == null) return null;
  return { url, text: stripHtmlToText(html) };
}

function sameSiteHref(base: URL, href: string): string | null {
  try {
    const next = new URL(href, base);
    if (next.hostname !== base.hostname) return null;
    if (next.protocol !== 'http:' && next.protocol !== 'https:') return null;
    let path = next.pathname.replace(/\/+$/, '') || '/';
    if (/\.(pdf|jpg|jpeg|png|gif|webp|zip|svg|css|js|ico|xml)(\?|$)/i.test(path)) return null;
    next.hash = '';
    return next.toString();
  } catch {
    return null;
  }
}

function extractInternalLinks(html: string, base: URL): string[] {
  const out: string[] = [];
  const re = /<a\s+[^>]*href=["']([^"'#]+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const abs = sameSiteHref(base, m[1]);
    if (abs && !out.includes(abs)) out.push(abs);
  }
  return out;
}

export async function crawlSiteForText(startUrl: string): Promise<{
  ok: boolean;
  error?: string;
  baseUrl: string;
  pages: Array<{ url: string; text: string }>;
  corpus: string;
}> {
  const base = normalizeStartUrl(startUrl);
  if (!base) {
    return { ok: false, error: 'Invalid or disallowed URL.', baseUrl: '', pages: [], corpus: '' };
  }

  const visited = new Set<string>();
  const enqueued = new Set<string>();
  type Pending = { url: string; score: number };
  const pending: Pending[] = [{ url: base.toString(), score: 1_000 }];
  enqueued.add(base.toString());
  const pages: Array<{ url: string; text: string }> = [];

  while (pending.length > 0 && pages.length < MAX_PAGES) {
    pending.sort((a, b) => b.score - a.score);
    const { url } = pending.shift()!;
    if (visited.has(url)) continue;
    visited.add(url);

    const html = await fetchHtmlBounded(url);
    if (html == null) continue;

    const text = stripHtmlToText(html);
    if (text.length > 200) pages.push({ url, text });

    if (pages.length < MAX_PAGES) {
      for (const link of extractInternalLinks(html, base)) {
        if (visited.has(link) || enqueued.has(link)) continue;
        enqueued.add(link);
        pending.push({ url: link, score: scoreUrlForProgramPageLikelihood(link) });
      }
    }
  }

  const approxCorpusLen = () => pages.reduce((sum, pg) => sum + pg.text.length, 0);

  if (approxCorpusLen() < MIN_IMPORT_CORPUS_CHARS && pages.length < MAX_PAGES) {
    for (const path of FALLBACK_PROGRAM_PATHS) {
      try {
        const u = new URL(path, base);
        const s = u.toString();
        if (!visited.has(s) && !enqueued.has(s)) {
          enqueued.add(s);
          pending.push({ url: s, score: 620 });
        }
      } catch {
        /* ignore */
      }
    }
    while (pending.length > 0 && pages.length < MAX_PAGES) {
      pending.sort((a, b) => b.score - a.score);
      const { url } = pending.shift()!;
      if (visited.has(url)) continue;
      visited.add(url);

      const html2 = await fetchHtmlBounded(url);
      if (html2 == null) continue;

      const text = stripHtmlToText(html2);
      if (text.length > 200) pages.push({ url, text });

      if (pages.length < MAX_PAGES) {
        for (const link of extractInternalLinks(html2, base)) {
          if (visited.has(link) || enqueued.has(link)) continue;
          enqueued.add(link);
          pending.push({ url: link, score: scoreUrlForProgramPageLikelihood(link) });
        }
      }
    }
  }

  if (pages.length === 0) {
    return {
      ok: false,
      error: 'Could not read any HTML pages from that site (blocked, non-HTML, or empty).',
      baseUrl: base.origin,
      pages: [],
      corpus: '',
    };
  }

  const corpus = pages
    .map((p) => `--- PAGE: ${p.url}\n${p.text}`)
    .join('\n\n')
    .slice(0, MAX_CORPUS_CHARS);

  return { ok: true, baseUrl: base.origin, pages, corpus };
}

const EXTRACTION_SCHEMA = `{
  "programs": [ { "name": string, "description": string|null, "evidence": string|null, "confidence": number } ],
  "campaigns": [ { "name": string, "description": string|null, "goalHint": number|null, "endDateHint": string|null, "evidence": string|null, "confidence": number } ],
  "ambiguous": [ { "title": string, "lean": "program"|"campaign", "reason": string } ]
}`;

export function buildSiteImportExtractionPrompt(
  corpus: string,
  orgName: string | null,
): { system: string; user: string } {
  const system = `You extract structured nonprofit ENTITIES from website text for import into a workspace.
CLASSIFICATION (critical):
- PROGRAM: Ongoing mission delivery - services, clients/beneficiaries, recurring operations, "what we do every day", education/health/arts programming, no primary fundraising dollar goal.
- CAMPAIGN: Time-bound fundraising or advocacy push - capital campaign, annual fund, giving day, "help us raise $X by [date]", gala ticket sales AS a fundraiser (not the gala program description unless it's clearly a fund drive).
- If a page mixes both, split into one program (services) and one campaign (fundraising) when clearly separable; otherwise put ONE entry in "ambiguous" with lean + reason.

Rules:
- Only use facts present in the TEXT; do not invent grants, amounts, or partners.
- Merge duplicates (same initiative) into a single strongest entry.
- confidence: 0-1 for how clear the classification is.
- evidence: short snippet or "PAGE: url" reference.

Return JSON ONLY matching: ${EXTRACTION_SCHEMA}

${PROVENANCE_DIRECTIVE}`;

  // The corpus is text crawled from a site this organization named but does not control
  // the contents of at extraction time. It is the most obviously attacker-writable input
  // in this file, so it is fenced as data. `stripHtmlToText` above is the other half of
  // the same defense: it stops the page from spelling a delimiter with entities.
  const user = `Organization name (hint): ${orgName || 'Unknown'}

WEBSITE TEXT:
${fenceUntrusted('IMPORTED WEBSITE TEXT', corpus)}`;

  return { system, user };
}

export async function geminiExtractSiteEntities(
  _apiKey: string,
  system: string,
  user: string,
): Promise<SiteImportExtraction> {
  const { text } = await sovereignGenerateJson({
    systemInstruction: system,
    userText: user,
    temperature: 0.2,
  });
  try {
    return parseExtractionJson(JSON.parse(text || '{}'));
  } catch {
    return { programs: [], campaigns: [], ambiguous: [] };
  }
}

/** Low-temperature guess when `nonprofits.website_url` is empty - often returns null; validate via normalization. */
export async function guessNonprofitHomepageWithGemini(
  _apiKey: string,
  orgName: string,
  mission: string | null,
): Promise<{ url: string | null; confidence: number }> {
  const system = `You may suggest ONE public homepage URL for a U.S. nonprofit.
Return JSON ONLY: { "url": string | null, "confidence": number }.
Rules:
- url must be https and typically the domain root (e.g. https://example.org) unless the true homepage is unambiguous.
- If you are not reasonably sure this is the organization's primary site, return url: null and confidence 0.2.
- Never return social networks, GuideStar, or government portals as the org homepage.
- confidence is 0-1.`;

  const user = `Organization name: ${orgName.trim()}
Mission (optional): ${(mission || '').trim() || 'n/a'}`;

  const { text } = await sovereignGenerateJson({
    systemInstruction: system,
    userText: user,
    temperature: 0.1,
    maxOutputTokens: 256,
  });
  try {
    const raw = JSON.parse(text || '{}') as Record<string, unknown>;
    const rawUrl = raw.url != null ? String(raw.url).trim() : '';
    const normalized = tryNormalizePublicSiteUrl(rawUrl);
    const confidence = typeof raw.confidence === 'number' ? raw.confidence : 0;
    if (!normalized || confidence < 0.55) {
      return { url: null, confidence: 0 };
    }
    return { url: normalized, confidence: Math.min(1, confidence) };
  } catch {
    return { url: null, confidence: 0 };
  }
}

export function parseExtractionJson(raw: unknown): SiteImportExtraction {
  const empty: SiteImportExtraction = { programs: [], campaigns: [], ambiguous: [] };
  if (!raw || typeof raw !== 'object') return empty;
  const o = raw as Record<string, unknown>;
  const programs = Array.isArray(o.programs) ? o.programs : [];
  const campaigns = Array.isArray(o.campaigns) ? o.campaigns : [];
  const ambiguous = Array.isArray(o.ambiguous) ? o.ambiguous : [];

  return {
    programs: programs
      .filter((p): p is Record<string, unknown> => p && typeof p === 'object')
      .map((p) => ({
        name: String(p.name || '').trim() || 'Unnamed program',
        description: p.description != null ? String(p.description).trim() : null,
        evidence: p.evidence != null ? String(p.evidence).trim() : null,
        confidence: typeof p.confidence === 'number' ? p.confidence : 0.5,
      }))
      .filter((p) => p.name.length > 1),
    campaigns: campaigns
      .filter((p): p is Record<string, unknown> => p && typeof p === 'object')
      .map((p) => ({
        name: String(p.name || '').trim() || 'Unnamed campaign',
        description: p.description != null ? String(p.description).trim() : null,
        goalHint: typeof p.goalHint === 'number' ? p.goalHint : null,
        endDateHint: p.endDateHint != null ? String(p.endDateHint).trim() : null,
        evidence: p.evidence != null ? String(p.evidence).trim() : null,
        confidence: typeof p.confidence === 'number' ? p.confidence : 0.5,
      }))
      .filter((p) => p.name.length > 1),
    ambiguous: ambiguous
      .filter((p): p is Record<string, unknown> => p && typeof p === 'object')
      .map((p) => ({
        title: String(p.title || '').trim() || 'Untitled',
        lean: (p.lean === 'campaign' ? 'campaign' : 'program') as 'program' | 'campaign',
        reason: String(p.reason || '').trim(),
      }))
      .filter((p) => p.title.length > 1),
  };
}
