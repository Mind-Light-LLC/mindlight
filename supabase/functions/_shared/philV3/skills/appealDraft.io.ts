/**
 * Phil appeal_draft skill typed io + pure helpers (Edge / Deno runtime).
 *
 * Pure type + helper module per the `<skill>.io.ts` pattern: no runtime I/O, no DB,
 * no `any` (it does define the model-facing prompt strings, but makes no call). It
 * owns:
 *   - `matchesAppealDraftIntent` (keys ONLY on fundraising-appeal phrasing and STANDS
 *     DOWN on "letter" / "email" so it does not fight the appeal-letter recipe),
 *   - the `AppealDraftResult` type (no cascade signals: this is a generative skill,
 *     not one of the deterministic read pilots),
 *   - `buildAppealPrompt` (grounded prompt assembly) + `parseAppealReply` (JSON
 *     decode) + `applyCiteOrStrip` (keep only citations whose source the model used;
 *     an ungrounded draft survives with zero citations so the skill abstains),
 *   - the bounded, em-dash-free, money-word-free copy helpers.
 *
 * No cross-runtime import. No `any`. No em dashes.
 */

import type { PhilV3Citation } from '../citation.ts';
import type { AppealGrounding, AppealSource } from './appealDraft.port.ts';
import { formatVoiceDirective } from './orgVoice.io.ts';

/** The em dash this copy must never contain (codepoint form; no raw glyph in source). */
const EM_DASH = String.fromCharCode(0x2014);

/** Bound on the composed appeal body. */
export const APPEAL_BODY_MAX = 2400;

/** Bound on the tokens the strong-tier draft may consume. */
export const APPEAL_MAX_TOKENS = 900;

/** Bound on how many grounding sources are serialized into the prompt. */
const PROMPT_SOURCE_MAX = 12;

// ─── Routing predicate ─────────────────────────────────────────────────────────

/**
 * Fundraising-appeal phrasings the predicate recognizes. Deliberately narrow (interim
 * per spec Q1): a genuine "draft a fundraising appeal" routes here, while the
 * appeal-LETTER recipe keeps "letter" / "email" phrasings.
 */
const APPEAL_KEYWORDS: readonly string[] = [
  'fundraising appeal',
  'appeal draft',
  'annual appeal',
  'donation appeal',
];

/**
 * A composition verb immediately followed by the bare noun 'appeal'.
 *
 * This replaces the enumerated pair 'draft an appeal' / 'draft a appeal', which was a
 * verb-times-determiner cross product listing only one verb: 'write an appeal for our
 * spring campaign' matched nothing here and was taken by campaign_draft instead.
 *
 * The adjacency requirement is what keeps this narrow, and it is load-bearing: 'write a
 * fundraiser appeal for our community' has a word between the determiner and the noun,
 * so it does NOT match and stays with campaign_draft, which is where that case belongs.
 */
const APPEAL_COMPOSE_RE =
  /\b(?:draft|write|compose|prepare|put together)\s+(?:a|an|our)\s+appeal\b/i;

/**
 * Org-owned seasonal or annual appeal letters ("write our year end appeal letter")
 * ask for the grounded specialist (`appeal_draft`), whereas indefinite generic
 * letter / email requests ("draft a year-end appeal letter", "prepare an appeal email")
 * stand down to the `appeal_letter` recipe.
 */
const APPEAL_OWNED_LETTER_RE =
  /\bour\s+(?:year[-\s]?end|annual|fundraising|donation)\s+appeal\s+letter\b/i;

/** Stand-down cues: a generic letter / email intent belongs to the appeal-letter recipe. */
const APPEAL_STANDDOWN_RE = /\b(letter|email)\b/i;

/**
 * The appeal_draft `match()` predicate: true on a fundraising-appeal phrasing or an
 * org-owned seasonal/annual appeal letter ("our year-end appeal letter"), false when
 * the message asks for a generic letter or email recipe. Pure.
 */
export function matchesAppealDraftIntent(text: string): boolean {
  const lower = text.toLowerCase();
  if (APPEAL_OWNED_LETTER_RE.test(lower)) return true;
  if (APPEAL_STANDDOWN_RE.test(lower)) return false;
  if (APPEAL_KEYWORDS.some((kw) => lower.includes(kw))) return true;
  return APPEAL_COMPOSE_RE.test(lower);
}

// ─── Result type ────────────────────────────────────────────────────────────────

/** The composed appeal plus the surviving grounded citations. */
export interface AppealDraftResult {
  /** The bounded appeal body; empty when nothing grounded survived. */
  body: string;
  /** Citations for the org claims the appeal actually kept (cite-or-strip). */
  citations: PhilV3Citation[];
}

// ─── Copy (bounded, em-dash-free, no "money", no domain) ────────────────────────

/** Strip any em dash and bound a user-visible string. Pure; never throws. */
export function boundAppealText(value: string, max = APPEAL_BODY_MAX): string {
  const stripped = value.includes(EM_DASH) ? value.split(EM_DASH).join(', ') : value;
  const trimmed = stripped.trim();
  return trimmed.length > max ? trimmed.slice(0, max) : trimmed;
}

/** The abstain copy when the org has no mission / outcomes to ground an appeal. */
export const APPEAL_EMPTY_TEXT =
  'I need a bit of your story first. Once your mission and a program outcome are in the workspace, I can draft a grounded fundraising appeal.';

/** The abstain copy when the provider returned nothing usable. */
export const APPEAL_PROVIDER_FAILED_TEXT =
  'I could not draft the appeal right now. Please try again in a moment.';

/** The abstain copy when the draft came back with no grounded org claim to stand on. */
export const APPEAL_UNGROUNDED_TEXT =
  'I could not ground an appeal in your current mission and outcomes. Add a program outcome and try again.';

// ─── Prompt assembly (pure) ─────────────────────────────────────────────────────

/** The prompt pair the skill hands the provider. */
export interface AppealPrompt {
  system: string;
  user: string;
}

/** Serialize one grounding source into a keyed prompt line. */
function serializeSource(source: AppealSource): string {
  return `[${source.key}] ${boundAppealText(source.snippet, 400)}`;
}

/**
 * Build the grounded appeal prompt. The system rules forbid any org claim not backed
 * by a provided source, require a warm general-audience tone, ban the word "money" and
 * em dashes, and require a strict JSON reply `{ "body": string, "citedKeys": string[] }`
 * where every key is one of the provided source keys the body relied on. Pure.
 */
export function buildAppealPrompt(grounding: AppealGrounding): AppealPrompt {
  const org =
    grounding.orgName && grounding.orgName.trim().length > 0
      ? grounding.orgName.trim()
      : 'our organization';
  const sources = grounding.sources.slice(0, PROMPT_SOURCE_MAX).map(serializeSource).join('\n');
  // The org's own voice, when it has one on file. Appended as its own paragraph
  // rather than folded into the sentence run above, because the directive is
  // multi-line (samples are listed one per line) and joining it with ' ' would
  // collapse those lines into an unreadable wall.
  const voiceDirective = formatVoiceDirective(grounding.voice ?? null);
  const system = [
    [
      'You are Phil, drafting a warm, general fundraising appeal for a nonprofit.',
      'Only state facts about the organization that are backed by a provided [key] source.',
      'Do not invent programs, outcomes, numbers, or claims. If a claim has no source, leave it out.',
      'Write for a general supporter audience: sincere, specific, and grounded, not salesy.',
      'Never use the word "money" (say "giving", "support", or "gift"). Never use an em dash.',
      'Reply with STRICT JSON only: { "body": string, "citedKeys": string[] }.',
      'citedKeys must list every [key] whose fact you used in the body, and nothing else.',
    ].join(' '),
    voiceDirective,
  ]
    .filter((part) => part.length > 0)
    .join('\n\n');
  const user = [
    `Organization: ${org}.`,
    'Grounding sources (cite by [key]):',
    sources.length > 0 ? sources : '(none)',
    'Draft the appeal now as strict JSON.',
  ].join('\n');
  return { system, user };
}

// ─── Reply decode + cite-or-strip (pure) ────────────────────────────────────────

/** The decoded provider reply. */
export interface AppealReply {
  body: string;
  citedKeys: string[];
}

/**
 * Decode the provider's JSON reply. Tolerant: extracts the first JSON object, reads
 * `body` (string) and `citedKeys` (string[]); on any parse failure returns the raw
 * text as the body with no keys (which the cite-or-strip then treats as ungrounded).
 * Pure; never throws.
 */
export function parseAppealReply(text: string): AppealReply {
  const trimmed = text.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
      const body = typeof parsed.body === 'string' ? parsed.body : '';
      const citedKeys = Array.isArray(parsed.citedKeys)
        ? parsed.citedKeys.filter((k): k is string => typeof k === 'string')
        : [];
      return { body, citedKeys };
    } catch {
      // fall through to the raw-text fallback
    }
  }
  return { body: trimmed, citedKeys: [] };
}

/**
 * Apply cite-or-strip: keep only the citations whose source key the model declared it
 * used, and bound the body. An ungrounded reply (no declared key resolves to a source)
 * yields zero citations, so the skill abstains rather than emit an unsupported org
 * claim. Pure; never throws.
 */
export function applyCiteOrStrip(
  reply: AppealReply,
  grounding: AppealGrounding,
): AppealDraftResult {
  const index = new Map<string, AppealSource>();
  for (const source of grounding.sources) index.set(source.key, source);
  const citations: PhilV3Citation[] = [];
  const seen = new Set<string>();
  for (const key of reply.citedKeys) {
    const source = index.get(key);
    if (source && !seen.has(key)) {
      seen.add(key);
      citations.push(source.citation);
    }
  }
  const body = boundAppealText(reply.body);
  // An ungrounded draft (no surviving citation) is dropped: the skill abstains.
  if (citations.length === 0 || body.length === 0) return { body: '', citations: [] };
  return { body, citations };
}
