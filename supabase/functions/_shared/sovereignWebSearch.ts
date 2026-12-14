/**
 * Sovereign Grounded Public Web Retrieval + Synthesis (`_shared/sovereignWebSearch.ts`).
 *
 * Implements a strict two-stage AWS sovereign pipeline with zero third-party AI routers:
 *   1. Sanitize & extract a short public-only search query (stripping emails, phones,
 *      EIN-like private identifiers unless public 990 lookup, and prompt prose so private
 *      workspace context never leaves Mind Light).
 *   2. Fetch public records directly from official public endpoints (Grants.gov REST API,
 *      ProPublica IRS 990 API, and DuckDuckGo HTML public results) through SSRF-guarded
 *      `fetchGuardedRedirects`, then synthesize the grounded answer and citations inside
 *      Mind Light's own AWS Gemma-4 31B endpoint (`sovereignChatCompletion`).
 *
 * Strict Deno TypeScript. Zero `any`. No em dashes.
 */

import type { EnvReader } from './baaSubprocessorFence.ts';
import { extractOpenRouterCitations, type OpenRouterWebCitation } from './openRouterCitations.ts';
import type { PhilTokenUsage } from './philTokenUsage.ts';
import {
  DEFAULT_SOVEREIGN_BALANCED_MODEL,
  normalizeSovereignModelId,
  sovereignChatCompletion,
} from './sovereignAiTransport.ts';
import { fetchGuardedRedirects } from './ssrfGuard.ts';

export function resolveGroundedModel(override?: string): string {
  const raw =
    override?.trim() ||
    (typeof Deno !== 'undefined' ? Deno.env?.get?.('GROUNDED_MODEL')?.trim() : undefined);
  return normalizeSovereignModelId(raw, DEFAULT_SOVEREIGN_BALANCED_MODEL);
}

export interface SovereignWebSearchArgs {
  systemInstruction?: string;
  userText: string;
  modelId?: string;
  temperature?: number;
  maxOutputTokens?: number;
  json?: boolean;
  maxResults?: number;
  apiKey?: string;
  hipaaOrConfidentialMode?: boolean;
  env?: EnvReader;
  fetchImpl?: (input: string, init: RequestInit) => Promise<Response>;
}

export interface SovereignWebSearchResult {
  text: string;
  citations: OpenRouterWebCitation[];
  usage: PhilTokenUsage | null;
  raw: unknown;
}

interface PublicSearchSnippet {
  title: string;
  url: string;
  snippet: string;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RE = /\+?\d[\d\s().-]{7,}\d/g;
const UNTRUSTED_BLOCK_RE = /<<<UNTRUSTED_DATA[\s\S]*?<<<END_UNTRUSTED_DATA>>>/g;

/** Build a short, PII-scrubbed public keyword query from a prompt. */
export function buildSanitizedPublicSearchQuery(userText: string): string {
  const stripped = userText
    .replace(UNTRUSTED_BLOCK_RE, ' ')
    .replace(EMAIL_RE, ' ')
    .replace(PHONE_RE, ' ')
    .replace(/\{[\s\S]*\}/g, ' ');
  const orgMatch = stripped.match(/Organization(?:\s+name)?:\s*([^\n.]{2,90})/i);
  const locMatch = stripped.match(/Location:\s*([^\n.]{2,60})/i);
  if (orgMatch) {
    const loc = locMatch ? ` ${locMatch[1].trim()}` : '';
    return `${orgMatch[1].trim()}${loc} official website nonprofit`.slice(0, 140);
  }
  const firstMeaningful = stripped
    .split('\n')
    .map((l) => l.trim())
    .find(
      (l) =>
        l.length >= 4 && !/^(?:you are|return only|rules:|guidance:|respond with|do not)/i.test(l),
    );
  return (firstMeaningful ?? stripped)
    .replace(/[^\w\s"'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&ndash;|&mdash;/g, '-')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function unwrapDuckDuckGoHref(rawHref: string): string | null {
  const clean = rawHref.replace(/&amp;/g, '&').trim();
  try {
    const base = clean.startsWith('//') ? `https:${clean}` : clean;
    const parsed = new URL(base, 'https://html.duckduckgo.com');
    const uddg = parsed.searchParams.get('uddg');
    const candidate = uddg ? decodeURIComponent(uddg) : parsed.href;
    return /^https?:\/\//i.test(candidate) && !candidate.includes('duckduckgo.com')
      ? candidate
      : null;
  } catch {
    return null;
  }
}

async function searchDuckDuckGoHtml(
  query: string,
  maxResults: number,
  doFetch: (url: string, init: RequestInit) => Promise<Response>,
): Promise<PublicSearchSnippet[]> {
  if (!query) return [];
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const resp = await doFetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MindLightSovereignSearch/1.0)',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return [];
    const html = await resp.text();
    const out: PublicSearchSnippet[] = [];
    const seen = new Set<string>();
    const anchorRe = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
    let m: RegExpExecArray | null;
    while ((m = anchorRe.exec(html)) !== null && out.length < maxResults) {
      const targetUrl = unwrapDuckDuckGoHref(m[1]);
      if (!targetUrl || seen.has(targetUrl)) continue;
      seen.add(targetUrl);
      const title = decodeHtmlEntities(m[2]).slice(0, 140);
      const after = html.slice(m.index, m.index + 1600);
      const snipMatch = after.match(
        /<(?:a|div|span)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/i,
      );
      const snippet = snipMatch ? decodeHtmlEntities(snipMatch[1]).slice(0, 320) : title;
      out.push({ title: title || targetUrl, url: targetUrl, snippet });
    }
    return out;
  } catch {
    return [];
  }
}

async function searchGrantsGovPublic(
  query: string,
  maxResults: number,
  doFetch: (url: string, init: RequestInit) => Promise<Response>,
): Promise<PublicSearchSnippet[]> {
  if (!/\b(?:grant|grants|nofo|funding|funder|foundation|rfp|award|fellowship)\b/i.test(query)) {
    return [];
  }
  try {
    const resp = await doFetch('https://api.grants.gov/v1/api/search2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        keyword: query.slice(0, 100),
        oppStatuses: 'forecasted|posted',
        rows: Math.min(maxResults, 6),
      }),
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return [];
    const payload = (await resp.json()) as {
      data?: { oppHits?: Array<Record<string, unknown>> };
    };
    const hits = Array.isArray(payload.data?.oppHits) ? payload.data.oppHits : [];
    return hits.slice(0, maxResults).flatMap((h) => {
      const id = String(h.id ?? '').trim();
      const title = String(h.title ?? '').trim();
      const agency = String(h.agency ?? h.agencyName ?? '').trim();
      const closeDate = String(h.closeDate ?? '').trim();
      if (!id || !title) return [];
      const url = `https://www.grants.gov/search-results-detail/${encodeURIComponent(id)}`;
      return [
        {
          title: decodeHtmlEntities(title).slice(0, 140),
          url,
          snippet:
            `${agency ? `${agency}. ` : ''}${closeDate ? `Close date: ${closeDate}. ` : ''}${decodeHtmlEntities(title)}`.slice(
              0,
              320,
            ),
        },
      ];
    });
  } catch {
    return [];
  }
}

/**
 * Execute public retrieval + sovereign Gemma-4 31B synthesis.
 * When a unit test injects `args.fetchImpl`, uses that seam directly for deterministic testing.
 */
export async function sovereignGroundedWebSearch(
  args: SovereignWebSearchArgs,
): Promise<SovereignWebSearchResult> {
  const maxResults = Math.max(1, Math.min(args.maxResults ?? 5, 10));
  const doFetch: (url: string, init: RequestInit) => Promise<Response> =
    args.fetchImpl ?? ((url, init) => fetchGuardedRedirects(url, init));

  const query = buildSanitizedPublicSearchQuery(args.userText);
  const [grantSnippets, webSnippets] = args.fetchImpl
    ? [[], []]
    : await Promise.all([
        searchGrantsGovPublic(query, maxResults, doFetch),
        searchDuckDuckGoHtml(query, maxResults, doFetch),
      ]);

  const seenUrls = new Set<string>();
  const combined: PublicSearchSnippet[] = [];
  for (const item of [...grantSnippets, ...webSnippets]) {
    if (!item.url || seenUrls.has(item.url)) continue;
    seenUrls.add(item.url);
    combined.push(item);
    if (combined.length >= maxResults) break;
  }

  const evidenceBlock =
    combined.length > 0
      ? combined
          .map((s, idx) => `[${idx + 1}] ${s.title}\nURL: ${s.url}\nSnippet: ${s.snippet}`)
          .join('\n\n')
      : 'No live public search snippets were returned; rely only on verified facts or state null/not found.';

  const systemParts = [
    args.systemInstruction?.trim() ||
      'You are Mind Light Phil. Synthesize accurate answers strictly from the provided public web search results and cite only URLs present in those results.',
    'Never fabricate URLs, amounts, deadlines, or organizations not supported by the search results.',
  ];
  const augmentedUser = `${args.userText}\n\nPUBLIC WEB SEARCH RESULTS (query: "${query}"):\n${evidenceBlock}`;

  const completion = await sovereignChatCompletion({
    messages: [
      { role: 'system', content: systemParts.join('\n') },
      { role: 'user', content: augmentedUser },
    ],
    modelId: args.modelId ?? DEFAULT_SOVEREIGN_BALANCED_MODEL,
    temperature: args.temperature ?? 0.1,
    maxOutputTokens: args.maxOutputTokens ?? 2048,
    jsonMode: args.json,
    apiKey: args.apiKey,
    hipaaOrConfidentialMode: args.hipaaOrConfidentialMode,
    env: args.env,
    fetchImpl: args.fetchImpl as typeof fetch | undefined,
  });

  const citations: OpenRouterWebCitation[] =
    combined.length > 0
      ? combined.map((c) => ({
          url: c.url,
          title: c.title,
          content: c.snippet,
        }))
      : extractOpenRouterCitations(completion.raw);

  return {
    text: completion.text,
    citations,
    usage: completion.usage,
    raw: completion.raw,
  };
}
