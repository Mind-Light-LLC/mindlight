/**
 * One-bounce synthesis guard for quantitative workspace lookup turns.
 *
 * When a person asks a direct quantitative or program-lookup question
 * ("How much have we received in donations?", "How many grants do we have open?",
 * "Which program has brought in the most donations?"), at least one workspace
 * read succeeded in-turn, and the model returns only a short filler preamble
 * ("I can certainly look into that for you.") with zero digits, zero dollar
 * signs, zero count/zero words, and zero citations, the loop bounces at most
 * ONCE so the model synthesizes the exact figure or count from the read result
 * already in context.
 *
 * Pure, dependency-free, no `any`, no em dashes.
 */

import type { RecordConsulted } from '../recordsConsulted.ts';

/** Direct quantitative or program-lookup prompt shapes. */
export const QUANTITATIVE_LOOKUP_PROMPT_RE =
  /\b(how much|how many|what(?:'s| is| are| have| did) (?:our |the )?(?:total|we (?:raised?|received?))|which program)\b/i;

/** Public-web or meta tools that do not count as workspace record reads. */
const NON_WORKSPACE_READ_TOOLS: ReadonlySet<string> = new Set([
  'search_public_web',
  'browse_public_page',
  'grant_search',
  'web_research',
  'load_tools',
]);

/** Pronoun uses of "one" that do not state a numeric count. */
const PRONOUN_ONE_RE =
  /\b(?:(?:this|that|which|any|each|every|no) one|one of (?:these|those|them|the following)|one (?:more|moment|sec(?:ond)?|thing|way|option|step|question))\b/gi;

/** Number words or explicit zero/empty-record statements in prose. */
const STATED_NUMBER_OR_ZERO_RE =
  /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|none|no\s+(?!problem\b|worries\b|doubt\b|question\b|matter\b|longer\b)[a-z]+|(?:do|does|did|have|has|had|are|is|were|was|can|could|wo|would|should)n['’]?t\s+(?:currently\s+)?(?:have|find|see|received?|raised?|access|break)\b|(?:do|does|did|have|has|is|are)\s+not\s+(?:currently\s+)?(?:have|find|see|received?|raised?|linked|tied|assigned|break)\b|cannot\s+break|unable\s+to\s+break)\b/i;

/** Bracketed record or aggregate citation marker (`[aggregate:get_giving_summary]`, `[program:id]`). */
const CITATION_MARKER_RE = /\[[a-z_]+:[^\]]+\]/i;

const MAX_PREAMBLE_WORDS = 60;
const MAX_PREAMBLE_CHARS = 400;

/** True when the user prompt asks a direct quantitative or program-lookup question. */
export function isQuantitativeLookupPrompt(message: string): boolean {
  return QUANTITATIVE_LOOKUP_PROMPT_RE.test(message ?? '');
}

/** Workspace read tool names that succeeded in-turn (`records > 0` from `pushRecordConsulted`). */
export function succeededWorkspaceReadTools(
  recordsConsulted: readonly RecordConsulted[],
): string[] {
  const out: string[] = [];
  for (const entry of recordsConsulted) {
    if (entry.records > 0 && !NON_WORKSPACE_READ_TOOLS.has(entry.tool)) {
      out.push(entry.tool);
    }
  }
  return out;
}

/**
 * True when the assistant's final text is a short filler or preamble carrying
 * zero digits, zero currency symbols, zero count/zero words, and zero citations.
 */
export function isPreambleOnlyAnswer(text: string): boolean {
  const trimmed = (text ?? '').trim();
  if (trimmed.length === 0 || trimmed.length > MAX_PREAMBLE_CHARS) return false;
  const words = trimmed.split(/\s+/).filter((w) => w.length > 0);
  if (words.length === 0 || words.length > MAX_PREAMBLE_WORDS) return false;
  if (/\d/.test(trimmed)) return false;
  if (/[$€£¥%]/.test(trimmed)) return false;
  if (CITATION_MARKER_RE.test(trimmed)) return false;
  const withoutPronounOne = trimmed.replace(PRONOUN_ONE_RE, ' ');
  if (STATED_NUMBER_OR_ZERO_RE.test(withoutPronounOne)) return false;
  return true;
}

/** Concise guidance note instructing the model to synthesize the figure/count from the read result. */
export function buildPreambleSynthesisNote(tools: readonly string[]): string {
  const unique = [...new Set(tools)];
  const primary = unique[0] ?? 'the read tool';
  return (
    `You already ran ${unique.join(', ')} this turn, so do not stop at a preamble or offer to look it up. ` +
    `State the exact figure or count returned by the read tool now with its [aggregate:${primary}] ` +
    `or [<kind>:<id>] citation (or state zero plainly if the read returned 0 rows).`
  );
}

export interface PreambleSynthesisCheckInput {
  readonly enabled: boolean;
  readonly alreadyBounced: boolean;
  readonly userMessage: string;
  readonly assistantText: string;
  readonly recordsConsulted: readonly RecordConsulted[];
}

/**
 * Return the one-bounce synthesis note when a quantitative lookup read succeeded
 * in-turn and the model returned only a citation-free, figure-free preamble;
 * otherwise `null`.
 */
export function preambleSynthesisBounceNote(input: PreambleSynthesisCheckInput): string | null {
  if (!input.enabled || input.alreadyBounced) return null;
  if (!isQuantitativeLookupPrompt(input.userMessage)) return null;
  const tools = succeededWorkspaceReadTools(input.recordsConsulted);
  if (tools.length === 0) return null;
  if (!isPreambleOnlyAnswer(input.assistantText)) return null;
  return buildPreambleSynthesisNote(tools);
}
