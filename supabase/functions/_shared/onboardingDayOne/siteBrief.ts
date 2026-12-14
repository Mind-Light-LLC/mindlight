/**
 * What an organization's own website says about it, for day one (Edge / Deno).
 *
 * Reads a few public pages and pulls three things a new workspace is asked to
 * confirm: the mission sentence, the programs it runs, and a contact email.
 * Extraction is grounded: the model is told to copy from the page text and
 * never to invent, and the email is found by regex on the page text, not by the
 * model, so it can only ever be an address that was actually on the site.
 *
 * SSRF: the URL comes from an anonymous request body, so candidate pages are
 * screened with the shared guard and fetched through fetchGuardedRedirects, as
 * onboardingDiscovery.ts does for the staff roster. Pure helpers are exported
 * for tests; the fetch and the model call are injectable.
 *
 * The prompt encodes facts about NONPROFITS (what a mission and a program are),
 * not about the model. No `any`. No cross-runtime import. No em dashes.
 */

import { stripHtml } from '../onboardingDiscovery.ts';
import {
  DEFAULT_SOVEREIGN_ROUTER_MODEL,
  hasSovereignAiEnv,
  sovereignChatCompletion,
} from '../sovereignAiTransport.ts';
import { fetchGuardedRedirects, isPublicHttpUrl } from '../ssrfGuard.ts';

export type GuardedFetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface SiteProgram {
  name: string;
  /** One sentence from the site, or empty. */
  description: string;
}

export interface SiteBrief {
  mission: string | null;
  programs: SiteProgram[];
  contactEmail: string | null;
  /** Pages that answered 200, so the source line can name them. */
  pagesRead: string[];
}

export const EMPTY_SITE_BRIEF: SiteBrief = {
  mission: null,
  programs: [],
  contactEmail: null,
  pagesRead: [],
};

const PROGRAM_PATHS = [
  '',
  '/about',
  '/programs',
  '/services',
  '/what-we-do',
  '/our-work',
  '/contact',
];

/** Candidate pages most likely to name mission, programs and a contact, homepage first. */
export function programPages(websiteUrl: string): string[] {
  try {
    const u = new URL(websiteUrl.startsWith('http') ? websiteUrl : `https://${websiteUrl}`);
    if (!isPublicHttpUrl(u.origin)) return [];
    return PROGRAM_PATHS.map((p) => `${u.origin}${p}`);
  } catch {
    return [];
  }
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const IMAGE_EXT_RE = /\.(png|jpe?g|gif|svg|webp)$/i;
const SHARED_MAILBOX_RE = /^(info|contact|hello|office|admin|mail|support)@/;

/**
 * The first email address written on the site, preferring one on the site's
 * own domain and a named mailbox over a shared one (info@, contact@). A shared
 * mailbox is still a real contact, so it is kept when it is all there is.
 */
export function findContactEmail(pageText: string, websiteUrl: string | null): string | null {
  const found = Array.from(
    new Set((pageText.match(EMAIL_RE) ?? []).map((e) => e.toLowerCase())),
  ).filter((e) => !IMAGE_EXT_RE.test(e));
  if (found.length === 0) return null;
  let host = '';
  try {
    const raw = websiteUrl ?? '';
    host = new URL(raw.startsWith('http') ? raw : `https://${raw}`).hostname
      .replace(/^www\./, '')
      .toLowerCase();
  } catch {
    host = '';
  }
  const onDomain = host ? found.filter((e) => e.endsWith(`@${host}`)) : [];
  const pool = onDomain.length > 0 ? onDomain : found;
  return pool.find((e) => !SHARED_MAILBOX_RE.test(e)) ?? pool[0];
}

/** The extraction prompt. Grounded, no invention, JSON only. */
export function buildSiteBriefPrompt(orgName: string, pageText: string): string {
  return [
    `You are reading the public website of the nonprofit "${orgName}".`,
    'From the page text below, return JSON with exactly these keys:',
    '  "mission": the organization\'s mission statement as one or two sentences copied from the text, or null if none appears;',
    '  "programs": an array of up to 8 objects {"name","description"}, one per distinct program or service the organization itself runs, name copied from the text, description one sentence copied or closely paraphrased from the text, or an empty array.',
    'Never invent a program, a mission, or a name that is not in the text. Do not list donate, volunteer, events, news, or contact pages as programs.',
    'Respond with JSON only.',
    '',
    'PAGE TEXT:',
    pageText.slice(0, 14000),
  ].join('\n');
}

function extractJson(text: string): string {
  const match = text.match(/\{[\s\S]*\}/);
  return match ? match[0] : '{}';
}

function cleanStr(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

/** Pure: shape the model's answer, dropping anything without a name. */
export function parseSiteBriefResult(jsonText: string): Pick<SiteBrief, 'mission' | 'programs'> {
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(extractJson(jsonText)) as Record<string, unknown>;
  } catch {
    return { mission: null, programs: [] };
  }
  const seen = new Set<string>();
  const programs: SiteProgram[] = [];
  const raw = Array.isArray(parsed.programs) ? parsed.programs : [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const name = cleanStr(row.name, 120);
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    programs.push({ name, description: cleanStr(row.description, 280) });
    if (programs.length >= 8) break;
  }
  const mission = cleanStr(parsed.mission, 600) || null;
  return { mission, programs };
}

async function defaultSovereignBrief(prompt: string, key: string): Promise<string> {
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
 * Read the site and extract mission, programs and a contact email. Best effort:
 * every failure returns what was found so far, never a throw. The email needs
 * no model; mission and programs need a key or an injected caller.
 */
export async function readSiteBrief(input: {
  orgName: string;
  websiteUrl: string | null;
  geminiKey: string;
  fetchImpl?: GuardedFetch;
  callGemini?: (prompt: string) => Promise<string>;
}): Promise<SiteBrief> {
  if (!input.websiteUrl) return EMPTY_SITE_BRIEF;
  const f = input.fetchImpl ?? fetchGuardedRedirects;
  const pagesRead: string[] = [];
  let text = '';
  for (const url of programPages(input.websiteUrl)) {
    if (text.length > 14000) break;
    try {
      const resp = await f(url, { signal: AbortSignal.timeout(2500) });
      if (resp.ok) {
        text += ' ' + stripHtml(await resp.text());
        pagesRead.push(url);
      }
    } catch {
      /* unreachable or SSRF-blocked page */
    }
  }
  const contactEmail = findContactEmail(text, input.websiteUrl);
  if (!text.trim() || (!input.geminiKey && !input.callGemini && !hasSovereignAiEnv())) {
    return { mission: null, programs: [], contactEmail, pagesRead };
  }
  try {
    const prompt = buildSiteBriefPrompt(input.orgName, text);
    const raw = input.callGemini
      ? await input.callGemini(prompt)
      : await defaultSovereignBrief(prompt, input.geminiKey);
    return { ...parseSiteBriefResult(raw), contactEmail, pagesRead };
  } catch {
    return { mission: null, programs: [], contactEmail, pagesRead };
  }
}
