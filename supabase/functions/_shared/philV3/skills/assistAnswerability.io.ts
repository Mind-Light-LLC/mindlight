/**
 * Phil assist answerability typed io + pure helpers (Edge / Deno runtime).
 *
 * The assist skill's NON-ORG-FACTUAL answer surface: the pure classification +
 * capability-answer logic that lets assist stop over-abstaining on capability /
 * meta questions and general nonprofit-domain questions, WITHOUT ever loosening
 * the org-factual abstain. Per the `<skill>.io.ts` pattern this module is pure:
 * no I/O, no provider, no DB, no `any`. It declares:
 *   - the closed `AssistTurnClass` union (`capability | general | org_factual`),
 *   - the DETERMINISTIC `classifyAssistTurn` (the ORG-VALUE guard checked FIRST,
 *     then a closed capability / greeting keyword list, then a closed general
 *     how-it-works keyword list, defaulting to `org_factual` so ambiguity always
 *     favors the grounded-or-abstain path), mirroring the closed-keyword +
 *     negative-guard idiom of `matchesStrategizeIntent`,
 *   - the curated, honest `CAPABILITY_DESCRIPTION` string (the single edit point
 *     for what v3 says it can do; identical for every org, names no domain),
 *   - the caps object `ASSIST_ANSWERABILITY_CAPS` (the single bound edit point),
 *   - the pure `buildCapabilityPrompt` / `buildGeneralPrompt` builders (both
 *     FORBID inventing any org-specific fact and forbid em dashes),
 *   - the pure `parseNonFactualReply` (extract `{ answer }` from JSON or fall back
 *     to the raw text) and `boundNonFactualAnswer` (strip em dashes via the
 *     shipped `stripEmDash`, DROP any sentence carrying a `[kind:ref]` citation
 *     marker so the non-factual path can never smuggle a fabricated org citation,
 *     collapse whitespace, bound length), and
 *   - the deterministic `capabilityFallbackReply` / `generalFallbackReply` used
 *     when no provider is present or the provider errors (CI needs no live LLM).
 *
 * The anti-fabrication guarantee on this path lives in the SKILL, not the
 * validator: the prompts forbid org facts, `boundNonFactualAnswer` drops any
 * marked sentence, and the skill hard-codes `citations: []` + `assertedClaims: []`
 * so the verdict passes the evidence gate honestly with `factualClaimCount: 0`.
 * The ONLY way to assert an org fact stays the unchanged org-factual path that
 * runs full cite-or-strip.
 *
 * Reuses the grant_draft pure helpers (`splitSentences`, `stripEmDash`) via the
 * same relative import `assist.io.ts` uses. No cross-runtime import. No `any`. No
 * em dashes.
 */

import { joinSentenceSegments, splitSentenceSegments, stripEmDash } from './grantDraft.io.ts';
import { composeSystemPrompt, PHIL_IDENTITY } from '../identity.ts';

// ─── Caps (the single bound edit point) ──────────────────────────────────────

/** Bounds that keep the non-factual answer bounded regardless of model output. */
export const ASSIST_ANSWERABILITY_CAPS = {
  /** Defensive cap on the surviving non-factual answer length. */
  answerMax: 2000,
} as const;

// ─── The turn classification (pure, deterministic, single LLM-free pass) ──────

/**
 * The closed turn classification the assist skill keys off. `capability` is a
 * capability / meta question or a greeting; `general` is a general
 * nonprofit-domain how-it-works question; `org_factual` is anything asserting (or
 * asking for) an org-specific value, AND the conservative default for an
 * unrecognized turn so ambiguity always favors the grounded-or-abstain path.
 */
export type AssistTurnClass = 'capability' | 'general' | 'org_factual';

/**
 * The ORG-VALUE guard. ANY hit forces `org_factual`, even when a capability or
 * general keyword is also present, so a turn that asks for an org-specific value
 * is org-factual no matter how it is phrased (the load-bearing anti-loophole).
 * A closed list of possessive org framings PAIRED WITH a value noun (or an
 * explicit value verb). It deliberately does NOT include a bare `our ` token: the
 * possessive alone is not a value request ("what would you help our team with
 * today?" is a capability question, the exact prod-failing prompt this slice
 * fixes), so the guard keys on the possessive-plus-value-noun phrasings below.
 * Every org-value phrasing the test table exercises hits one of these. Lower-cased
 * substring match.
 */
const ORG_VALUE_GUARD: readonly string[] = [
  'my organization',
  'my nonprofit',
  'this organization',
  'this nonprofit',
  'we have',
  'do we have',
  'our biggest',
  'our largest',
  'our mission',
  'our budget',
  'our grant',
  'our revenue',
  'our donors',
  'our programs',
  'our annual',
  'how much do we',
  'how many do we',
  'who are our',
  'what is our',
  'what are our',
];

/**
 * Real work, drafting, connector, and multi-topic request guards. Any match forces
 * `org_factual` (deep aware lane with real tools) so substantive work is never
 * hijacked into a canned capability/general quick-lane reply or skipped grounding.
 */
const REAL_WORK_ACTION_RE =
  /\b(?:draft|write|compose|rewrite|edit|revise|send|email|text|sms|pull|fetch|summarize|summary|analy[sz]e|review|check|audit|reconcil\w*|categori[sz]e|import|export|upload|schedule|create|add|record|log|update|delete|remove|find|search|look\s*up|compare|calculate|prepare|build|generate|track)\b/i;

const CONNECTOR_WORK_RE =
  /\b(?:connect|link|sync|integrate|disconnect|reconnect|authorize|oauth|quickbooks|qbo|google\s+drive|gdrive|gmail|outlook|onedrive|microsoft\s+365|slack|stripe|plaid|salesforce|bloomerang|little\s+green\s+light|mailchimp|hubspot|dropbox|notion|airtable|zapier)\b/i;

const MULTI_TOPIC_CONNECTOR_RE =
  /\b(?:and\s+also|and\s+then|also\s+please|plus\s+we\s+need|on\s+top\s+of\s+that)\b/i;

const MULTI_ITEM_LIST_RE = /\n\s*(?:[-*]|\d+[.)])\s+/;

/**
 * True when the turn asks for real work, drafting, a connector/integration action,
 * or a multi-topic / multi-part request that must route to the full model-first loop.
 */
export function isRealWorkOrMultiTopicRequest(text: string): boolean {
  if (typeof text !== 'string' || text.trim().length === 0) return false;
  if (REAL_WORK_ACTION_RE.test(text) || CONNECTOR_WORK_RE.test(text)) return true;
  if (MULTI_TOPIC_CONNECTOR_RE.test(text) || MULTI_ITEM_LIST_RE.test(text)) return true;
  if (text.includes(';')) return true;
  const questionMarks = text.match(/\?/g);
  return (questionMarks?.length ?? 0) >= 2;
}

/**
 * Standalone greeting matcher. Only matches when the entire message is a short
 * greeting with no task payload (so "Good morning, summarize spending" never
 * misclassifies as capability).
 */
const STANDALONE_GREETING_RE =
  /^(?:hello|hi|hey|good\s+morning|good\s+afternoon|good\s+evening)(?:[,!\s]+(?:phil|there|team|everyone))*[!.,\s]*$/i;

/**
 * Capability / meta phrases. A closed allow-list, not a catch-all
 * (the default stays `org_factual`). Checked only AFTER the org-value and
 * real-work / multi-topic guards miss.
 */
const CAPABILITY_KEYWORDS: readonly string[] = [
  'what can you do',
  'what can you help',
  'what would you help',
  'how can you help',
  'how do you work',
  'what are you',
  'who are you',
  'what do you do',
  'help me get started',
  'getting started',
];

/** Workspace setup / onboarding guidance (tolerant of common typos like "workpsace"). */
const SETUP_ONBOARDING_RE =
  /\b(?:set\s*up|setup|onboard(?:ing)?|configure)\b.{0,24}\b(?:work\s*sp?a?ce|workpsace|org|organization|account|tools?|integrations?|stack)\b|\b(?:help\s+(?:me|us)|how\s+(?:do|can)\s+(?:i|we))\s+(?:set\s*up|onboard)\b/i;

/**
 * General nonprofit-domain how-it-works phrases. A closed allow-list; anything
 * outside it (and outside the capability list, and not caught by the org-value
 * guard) defaults to `org_factual`. Checked only AFTER the guard and capability
 * lists miss.
 */
const GENERAL_KEYWORDS: readonly string[] = [
  'how do grant',
  'how does a grant',
  'how do grants',
  'how do deadlines',
  'how does fundraising',
  'what is a 501',
  'how do nonprofits',
  'in general',
  'generally work',
  'best practice',
  'how should a nonprofit',
  'what is the difference between',
];

/**
 * Classify one inbound turn. DETERMINISTIC, no provider call. Order of checks
 * (the ORG-VALUE guard wins): (1) an org-specific value request -> `org_factual`;
 * (2) else a capability / greeting keyword -> `capability`; (3) else a general
 * how-it-works keyword -> `general`; (4) else -> `org_factual` (the conservative
 * default). Pure; never throws. The polarity is chosen so ambiguity favors
 * evidence discipline, exactly the negative-guard-plus-default posture of
 * `matchesStrategizeIntent`.
 */
export function classifyAssistTurn(text: string): AssistTurnClass {
  const lower = text.toLowerCase();
  // (1) Org-value and real-work / connector / multi-topic guards win over everything.
  if (
    ORG_VALUE_GUARD.some((phrase) => lower.includes(phrase)) ||
    isRealWorkOrMultiTopicRequest(text)
  ) {
    return 'org_factual';
  }
  // (2) Capability / meta / standalone greeting / workspace setup guidance.
  if (
    CAPABILITY_KEYWORDS.some((phrase) => lower.includes(phrase)) ||
    STANDALONE_GREETING_RE.test(lower.trim()) ||
    SETUP_ONBOARDING_RE.test(lower)
  ) {
    return 'capability';
  }
  // (3) General nonprofit-domain how-it-works.
  if (GENERAL_KEYWORDS.some((phrase) => lower.includes(phrase))) return 'general';
  // (4) Conservative default: demand grounding or abstain.
  return 'org_factual';
}

// ─── The curated capability description (the single edit point) ───────────────

/**
 * The honest, curated description of what Phil actually does today. The single
 * edit point for the capability copy. Names no domain, no URL, no email; states
 * no org-specific fact; identical for every nonprofit (no tier / plan / partner
 * weighting). When the registry grows or shrinks, this string is updated in the
 * same review that ships the skill change. PRESCRIPTIVE by the 2026-07-31 founder
 * standard: it leads with a concrete action menu (verb plus workspace object),
 * never a mission pitch, and the honest bar's prompt-contract leg gates exactly
 * that (a revert to "I help your team stay on top of ..." goes red offline). No
 * em dashes.
 */
export const CAPABILITY_DESCRIPTION: string =
  'I am Phil, the governed assistant for your nonprofit on Mind Light. Here is what I can do with you right now:\n\n' +
  '- **Grants and Funder Readiness**: draft answers for a grant application from your 990 and program outcomes, discover grant opportunities that fit you, track award obligations, and check 30-day reporting readiness.\n' +
  '- **Donors and Stewardship**: prepare a donor brief, segment unthanked or lapsed donors, and draft thank-you letters or campaign appeals for your approval.\n' +
  '- **Finance and Program Cost Allocation**: categorize your expenses, review your budget, track restricted versus unrestricted funds, and benchmark program-direct versus overhead against the 15% federal de minimis rate.\n' +
  '- **Programs, Events, and Compliance**: set up a program workspace, create an event, edit your Mission Ledger, and check IRS Form 990, 2026 OBBBA deduction rules, Uniform Guidance (2 CFR 200), and state charitable filing deadlines.\n' +
  '- **30-Minute Data Onboarding**: map your records now using the buttons below: [Import Donors CSV](navigate:donors:directory), [Connect QuickBooks or Bank](navigate:settings:integrations), [Map Funds and Books](navigate:financials:funds), [Add Grants and Award Letters](navigate:grants:applications), or [Import Programs](navigate:programs:import).\n\n' +
  'I answer questions about your organization only from your real data, and I tell you plainly when I do not have the data rather than guessing.';

// ─── The capability / general answer prompts (pure builders) ──────────────────

/** The shared structured-output instruction both non-factual prompts use. */
const NON_FACTUAL_JSON_INSTRUCTION =
  'Reply as JSON {"answer": string}. Use commas or periods, not dashes. Do not include any citation ' +
  'markers in square brackets.';

/**
 * Build the capability / meta answer prompt. The system prompt instructs the
 * model to answer as a structured action menu and onboarding guide drawn ONLY
 * from the provided capability description (the 2026-07-31 founder standard:
 * concrete verb-plus-object actions, never a mission statement) and to NEVER
 * state a specific fact about THIS nonprofit (no numbers, no grant names, no
 * budget, no mission text), because it has no org data on this path. Pure.
 */
export function buildCapabilityPrompt(question: string): { system: string; user: string } {
  const system =
    'You are Phil, the assistant for one nonprofit. Answer the user as a structured action ' +
    'menu drawn ONLY from the CAPABILITY description provided below: keep the bulleted sections ' +
    'covering Grants, Donors, Finance, Programs and Compliance, and 30-Minute Data Onboarding, ' +
    'including concrete actions like draft answers for a grant application, discover grant ' +
    'opportunities, prepare a donor brief, categorize your expenses, review your budget, set up ' +
    'a program workspace, create an event, and edit your Mission Ledger. Preserve the markdown ' +
    'navigation links ([Import Donors CSV](navigate:donors:directory), ' +
    '[Connect QuickBooks or Bank](navigate:settings:integrations), ' +
    '[Map Funds and Books](navigate:financials:funds), ' +
    '[Add Grants and Award Letters](navigate:grants:applications), ' +
    '[Import Programs](navigate:programs:import)) so the user can click them directly. Never ' +
    'answer with a mission statement or value pitch. You have NO data about this specific ' +
    'organization on this path, so you MUST NOT state any specific fact about this nonprofit: ' +
    'no org-specific numbers, no grant names, no budget, no mission text, no program names. ' +
    NON_FACTUAL_JSON_INSTRUCTION;
  const user = `CAPABILITY:\n${CAPABILITY_DESCRIPTION}\n\nQUESTION: ${question}`;
  return { system: composeSystemPrompt(PHIL_IDENTITY, system), user };
}

/**
 * Build the general nonprofit-domain answer prompt. The system prompt instructs
 * the model to answer the general how-it-works question from general knowledge in
 * two or three sentences and to EXPLICITLY avoid asserting anything specific about
 * this organization, inviting an org-specific question if the user wants org data.
 * Pure.
 */
export function buildGeneralPrompt(question: string): { system: string; user: string } {
  const system =
    'You are Phil, the assistant for one nonprofit. Answer the general nonprofit-domain ' +
    'question from general knowledge concisely, choosing the structure and message length ' +
    'that fit the question. You have NO data about this ' +
    'specific organization on this path, so you MUST NOT assert anything specific about this ' +
    'nonprofit: no numbers, no grant names, no budget, no mission text, no program names. If ' +
    'the user wants details about their own organization, invite them to ask an org-specific ' +
    'question. ' +
    NON_FACTUAL_JSON_INSTRUCTION;
  const user = `QUESTION: ${question}`;
  return { system: composeSystemPrompt(PHIL_IDENTITY, system), user };
}

// ─── Parse + bound (pure; the anti-fabrication strip) ─────────────────────────

/**
 * Parse the provider reply: extract `{ answer }` from JSON when present, otherwise
 * use the raw text. The model is asked for `{ answer: string }`; a non-JSON or
 * malformed reply yields the trimmed raw text. Pure; never throws.
 */
export function parseNonFactualReply(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length === 0) return '';
  try {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return trimmed;
    const parsed = JSON.parse(trimmed.slice(start, end + 1)) as unknown;
    if (typeof parsed !== 'object' || parsed === null) return trimmed;
    const obj = parsed as Record<string, unknown>;
    return typeof obj.answer === 'string' ? obj.answer : trimmed;
  } catch {
    return trimmed;
  }
}

/** Matches any inline `[kind:ref]`-style citation marker (the org-citation smell). */
const CITATION_MARKER = /\[[a-z]+:[^\]]+\]/i;

/**
 * Bound the non-factual answer. Strips em dashes via the shipped `stripEmDash`,
 * DROPS any sentence carrying a `[kind:ref]` citation marker (so a smuggled org
 * citation can never reach the envelope on this path), preserves the whitespace
 * between surviving sentences so markdown structure holds, and slices to
 * `ASSIST_ANSWERABILITY_CAPS.answerMax`. An all-marker input bounds to
 * empty (the skill then falls back to the deterministic reply). Pure; never
 * throws.
 */
export function boundNonFactualAnswer(text: string): string {
  const segments = splitSentenceSegments(stripEmDash(text));
  const kept = segments.filter((segment) => !CITATION_MARKER.test(segment.text));
  return joinSentenceSegments(kept).slice(0, ASSIST_ANSWERABILITY_CAPS.answerMax);
}

// ─── Deterministic fallbacks (no live LLM in CI) ──────────────────────────────

/**
 * The deterministic capability reply, used when no provider is present or it
 * errors. Derived from `CAPABILITY_DESCRIPTION` so the fallback says exactly what
 * the curated copy says. Carries no org fact and no citation marker, so it passes
 * `boundNonFactualAnswer` unchanged. Pure.
 */
export function capabilityFallbackReply(): string {
  return CAPABILITY_DESCRIPTION;
}

/**
 * The deterministic general reply, used when no provider is present or it errors.
 * States only that the answer is general and invites an org-specific question;
 * asserts no org fact and carries no citation marker. The question is echoed only
 * as a bounded, marker-free clause so the fallback stays honest and general. Pure.
 *
 * PRESCRIPTIVE by the same standard as `CAPABILITY_DESCRIPTION`, and asserted the
 * same way (T120, 2026-09-05). This reply used to close on "ask me an org-specific
 * question if you want details", which names no action a person can take, so a turn
 * that ended here scored zero on the online grader's actionability criterion while
 * reading as perfectly reasonable prose. The closing clause now names concrete
 * verb-plus-object actions drawn from the calibrated vocabulary in
 * `blockShapeGrader.ts`, and the middle clause says plainly that nothing in the
 * reply came from the org's records. The honest bar's leg 2 asserts BOTH over this
 * function, so a rewrite that drops either goes red. Fix wording by using
 * ACTION_VERBS, never by widening ACTION_VERBS.
 */
export function generalFallbackReply(question: string): string {
  const cleaned = stripEmDash(question)
    .replace(CITATION_MARKER, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const topic = cleaned.length > 0 ? ` about ${cleaned}` : '';
  return (
    `That is a general nonprofit-domain question${topic}, and I can share general guidance, ` +
    'but nothing here is drawn from your own records. Ask an org-specific question if you ' +
    'want an answer from your data, or name a step for me to take in your workspace: draft ' +
    'a grant answer, prepare a donor brief, or review your budget.'
  );
}
