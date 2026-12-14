/**
 * Mission Ledger - LLM extraction pass (Edge / Deno runtime).
 *
 * Sprint 1.3, the pass `extractors.ts` promised in its own header: "Sprint 1.3
 * will bolt the LLM evidence contract on top - those extractors land in a
 * separate module so this rule-based path stays available as a fallback when
 * the LLM call fails or budget is exhausted."
 *
 * WHY THIS EXISTS, measured rather than assumed. Over 8 real prod org websites
 * on 2026-08-26 the rule-based extractors hit mission on 1 of 8 and pillars on
 * 0 of 8. `extractPillarCandidates` requires an anchor phrase ("our programs",
 * "what we do") AND title-cased lines inside a 4 KB window; most nonprofit
 * sites carry exactly that information in prose instead. That is a shape
 * mismatch, not a tuning problem, which is why a better regex was never the
 * answer.
 *
 * THE EVIDENCE CONTRACT IS ENFORCED HERE, NOT REQUESTED IN THE PROMPT.
 * `types.ts` states the bootstrapper "never asserts facts not present in its
 * source corpus". A model asked politely for a verbatim quote will sometimes
 * hand back a paraphrase. So every candidate this module returns has its
 * `evidence` checked against the corpus (whitespace-collapsed, case-folded,
 * minimum length) and is DROPPED when the quote is not actually there. An
 * extraction that cannot be grounded is not returned. That check, not the
 * prompt, is what makes this pass safe to run unattended.
 *
 * PURE, with the model call injected as a `LedgerLlmCaller`. No provider
 * import, no env read at module scope, no DB, no clock. The bootstrapper owns
 * the concrete caller, so this module stays testable against a fake and the
 * provider stays swappable.
 *
 * FAIL-SOFT EVERYWHERE. A provider error, a non-JSON body, a malformed shape,
 * and an empty result all return null, and the caller composes from the
 * rule-based extractors exactly as it does today.
 *
 * No `any`. No em dashes. Strict mode.
 */

import type { PillarCandidate } from './extractors.ts';

/** Injected model seam: takes a prompt, resolves to the raw completion text. */
export type LedgerLlmCaller = (prompt: string) => Promise<string>;

/** Env reader seam (tests inject a fake). */
export type LedgerEnvGetter = (key: string) => string | undefined;

/** A single extracted statement plus the verbatim corpus span backing it. */
export interface LedgerLlmStatement {
  text: string;
  evidence: string;
}

/** What one extraction pass yields. Every field is independently droppable. */
export interface LedgerLlmExtraction {
  mission: LedgerLlmStatement | null;
  vision: LedgerLlmStatement | null;
  pillars: PillarCandidate[];
}

/**
 * The extraction flag env var name (DEFAULT OFF).
 *
 * Off by default because this pass costs a model call per bootstrapped org,
 * and the rule-based path still produces a usable (if thin) ledger with no
 * spend. Mirrors the action-tools posture rather than the navigate posture:
 * only an explicit `1` / `true` turns it on.
 */
export const LEDGER_LLM_FLAG = 'MISSION_LEDGER_LLM_EXTRACTION_ENABLED' as const;

/** Whether the LLM extraction pass runs. Explicit opt-in only. */
export function isLedgerLlmExtractionEnabled(env: LedgerEnvGetter): boolean {
  const raw = env(LEDGER_LLM_FLAG)?.trim().toLowerCase();
  return raw === '1' || raw === 'true';
}

/** Same evidence ceiling the rule-based extractors and source adapters use. */
const EVIDENCE_MAX_CHARS = 600;

/**
 * Shortest evidence span that can still prove a claim. A 3-character "we"
 * matches nearly any corpus, so a low bar would make the grounding check
 * decorative. 24 characters is roughly a clause.
 */
const EVIDENCE_MIN_CHARS = 24;

/** Bound on prompt size. Crawled corpora run long and the tail is nav chrome. */
const CORPUS_MAX_CHARS = 24_000;

/** Schema bounds, matching the Ledger table contract (3-9 pillars per org). */
const PILLAR_MAX = 9;
const PILLAR_NAME_MIN_CHARS = 4;
const PILLAR_NAME_MAX_CHARS = 80;

/** Collapse whitespace and case so a quote survives HTML-to-text reflowing. */
function normalizeForMatch(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Truncate to the shared evidence bound; null when empty after trimming. */
function clampEvidence(raw: string): string | null {
  const t = raw.trim();
  if (t.length === 0) return null;
  return t.length <= EVIDENCE_MAX_CHARS ? t : `${t.slice(0, EVIDENCE_MAX_CHARS)}...`;
}

/** Read a trimmed string field off an unknown record ('' when absent). */
function readString(rec: Record<string, unknown>, key: string): string {
  const value = rec[key];
  return typeof value === 'string' ? value.trim() : '';
}

/** Narrow an unknown to a plain (non-array) object. */
function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/**
 * The prompt. Deliberately asks for spans rather than summaries: the model's
 * job here is to LOCATE the org's own words, not to write better ones. The
 * output is then verified against the corpus, so a paraphrase costs the
 * candidate rather than corrupting the ledger.
 */
export function buildLedgerExtractionPrompt(corpus: string): string {
  const bounded = corpus.length <= CORPUS_MAX_CHARS ? corpus : corpus.slice(0, CORPUS_MAX_CHARS);
  return [
    'You are reading the public website text of a nonprofit organization.',
    'Identify what the organization says about itself. Do NOT write new prose.',
    '',
    'Return ONLY a JSON object with this exact shape:',
    '{',
    '  "mission": { "text": string, "evidence": string } | null,',
    '  "vision": { "text": string, "evidence": string } | null,',
    '  "pillars": [ { "name": string, "description": string | null, "evidence": string } ]',
    '}',
    '',
    'Rules, all of them strict:',
    '- "evidence" MUST be copied VERBATIM from the text below, character for',
    '  character. It is checked against the source. A paraphrased quote is',
    '  discarded and the field is lost.',
    '- "text" may tidy punctuation and capitalization only.',
    '- A pillar is a distinct program, service, or area of work the org runs.',
    '  Return between 0 and 9. Do not invent one to fill the list, and do not',
    '  return navigation labels ("Donate", "Contact", "About Us") as pillars.',
    '- Use null when the text does not say. An absent field is correct and',
    '  expected; a guessed one is a defect.',
    '',
    '--- WEBSITE TEXT ---',
    bounded,
  ].join('\n');
}

/** Pull the first balanced JSON object out of a completion (tolerates fences). */
function extractJsonObject(raw: string): Record<string, unknown> | null {
  const start = raw.indexOf('{');
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < raw.length; i += 1) {
    const ch = raw[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        try {
          const parsed: unknown = JSON.parse(raw.slice(start, i + 1));
          return asRecord(parsed);
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/**
 * The grounding gate. Returns the clamped evidence when the quote really
 * occurs in the corpus, else null. This is the single place a model claim
 * becomes an accepted fact, so it fails closed on every uncertainty.
 */
function groundEvidence(evidenceRaw: string, normalizedCorpus: string): string | null {
  if (evidenceRaw.length < EVIDENCE_MIN_CHARS) return null;
  const needle = normalizeForMatch(evidenceRaw);
  if (needle.length < EVIDENCE_MIN_CHARS) return null;
  if (!normalizedCorpus.includes(needle)) return null;
  return clampEvidence(evidenceRaw);
}

/** Narrow + ground one `{text, evidence}` node. Null when either half fails. */
function groundStatement(node: unknown, normalizedCorpus: string): LedgerLlmStatement | null {
  const rec = asRecord(node);
  if (!rec) return null;
  const text = readString(rec, 'text');
  if (text.length === 0) return null;
  const evidence = groundEvidence(readString(rec, 'evidence'), normalizedCorpus);
  if (!evidence) return null;
  return { text, evidence };
}

/** Narrow + ground the pillar array, enforcing the schema's name bounds. */
function groundPillars(node: unknown, normalizedCorpus: string): PillarCandidate[] {
  if (!Array.isArray(node)) return [];
  const out: PillarCandidate[] = [];
  const seen = new Set<string>();
  for (const entry of node) {
    if (out.length >= PILLAR_MAX) break;
    const rec = asRecord(entry);
    if (!rec) continue;
    const name = readString(rec, 'name');
    if (name.length < PILLAR_NAME_MIN_CHARS || name.length > PILLAR_NAME_MAX_CHARS) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    const evidence = groundEvidence(readString(rec, 'evidence'), normalizedCorpus);
    if (!evidence) continue;
    seen.add(key);
    const description = readString(rec, 'description');
    out.push({ name, description: description.length > 0 ? description : null, evidence });
  }
  return out;
}

/**
 * Parse and ground a raw completion against the corpus it was extracted from.
 * PURE and separately exported so the grounding rule is testable without a
 * provider. Returns null when nothing survived, so the caller can treat "the
 * model gave us nothing usable" and "the model call failed" identically.
 */
export function parseLedgerExtraction(raw: string, corpus: string): LedgerLlmExtraction | null {
  const obj = extractJsonObject(raw);
  if (!obj) return null;
  const normalizedCorpus = normalizeForMatch(corpus);
  if (normalizedCorpus.length === 0) return null;
  const extraction: LedgerLlmExtraction = {
    mission: groundStatement(obj.mission, normalizedCorpus),
    vision: groundStatement(obj.vision, normalizedCorpus),
    pillars: groundPillars(obj.pillars, normalizedCorpus),
  };
  const empty =
    extraction.mission === null && extraction.vision === null && extraction.pillars.length === 0;
  return empty ? null : extraction;
}

/**
 * Run one extraction pass. Never throws: any provider fault, malformed body,
 * or fully-ungrounded result resolves to null and the caller falls back to the
 * rule-based extractors.
 */
export async function extractLedgerWithLlm(
  corpus: string,
  call: LedgerLlmCaller,
): Promise<LedgerLlmExtraction | null> {
  if (corpus.trim().length === 0) return null;
  try {
    const raw = await call(buildLedgerExtractionPrompt(corpus));
    if (typeof raw !== 'string' || raw.trim().length === 0) return null;
    return parseLedgerExtraction(raw, corpus);
  } catch {
    return null;
  }
}
