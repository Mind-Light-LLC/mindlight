/**
 * Generic-clarify rejection: the ENFORCED half of the "ground the options in this
 * workspace" rule.
 *
 * Why this exists, measured rather than assumed. On 2026-08-25 the decision eval
 * gained an `expectAsk` dimension and the incumbent scored ask-grounded 0/2. Asked
 * "write our grant application", Sonnet offered `Federal / Foundation / Corporate`
 * while four NAMED applications sat one read away, and on `help-with-funding` it
 * read first and still answered in categories. Every check the clarify mechanism
 * made was structural (1-3 questions, 2-4 options, a header, non-empty text), and a
 * category quiz satisfies all of it, so the malformed-call retry path never fired.
 * The user is then made to translate an answer they already have into our taxonomy.
 *
 * Three rewrites of `CLARIFY_GUIDANCE` did not move it on either model. A rule that
 * lives only in the system prompt is advisory; this is the same rule stated where
 * the loop can act on it. When the turn has already read row-addressable records and
 * the options name none of them, the call is fed back as a note and the model asks
 * again, exactly as a MALFORMED call already is.
 *
 * The bar is deliberately low and the enforcement deliberately soft:
 *
 *   - ONE option naming a real record is enough. A mixed set (three real records
 *     plus "something else") is the shape we want, not a violation.
 *   - It only runs when row-addressable sources were actually retrieved. A turn that
 *     read nothing citable has nothing to name, and a genuinely category-shaped gap
 *     (a tone, a length, a brand-new thing) is a legitimate question, not a defect.
 *   - The loop bounces at most ONCE per turn. A false "generic" verdict therefore
 *     costs one extra provider round and the user still gets their question; a false
 *     "grounded" verdict costs exactly what today already costs. That asymmetry is
 *     what makes a heuristic safe to run in the hot path.
 *
 * Pure and dependency-free on purpose, so the whole rule is unit-testable without a
 * provider, a database, or a live turn. See `.claude/rules/` on intrinsic-not-cosmetic
 * fixes, and the clarify-grounding test suite for the cases this is pinned to.
 */

import type { PhilV3ClarifyQuestion } from '../envelope.ts';
import type { RetrievedSource } from './types.ts';
import { isAblated } from '../ablation.ts';

/**
 * Note fed back when a well-formed `ask_clarifying_questions` call offered only
 * invented categories while named records were already in hand. Names the failure
 * and the fix rather than restating the rule: the model has the records, so the
 * instruction it needs is "use the titles", not "be more specific".
 */
export const GENERIC_CLARIFY_NOTE =
  'Those options are invented categories, and you have already read the real records ' +
  'this turn. Call ask_clarifying_questions again with each option NAMING one of the ' +
  'records you read, using the title the workspace uses for it. If more exist than four ' +
  'options allow, offer the most likely and say so in your lead-in. If no record can ' +
  'answer the gap, answer the user directly instead.';

/**
 * Note fed back when the model calls `ask_clarifying_questions` on an org-factual
 * turn before consulting any workspace read tool. Forces one read pass first so
 * the user is not quizzed on facts the workspace already holds.
 */
export const READ_BEFORE_CLARIFY_NOTE =
  'You have not read any workspace records yet this turn. Call the relevant read tool ' +
  'first (for example list_grant_applications, list_awarded_grants, list_active_programs, ' +
  'get_donation_summary, or get_organization_overview) so you know what records exist, ' +
  'then either answer directly from those records or call ask_clarifying_questions with ' +
  'options that name the real records.';

/**
 * Tokens too common to carry identity on their own. A shared run of only these is
 * coincidence ("of the", "for our"), not a record name.
 */
const STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'for',
  'from',
  'in',
  'is',
  'it',
  'my',
  'new',
  'of',
  'on',
  'or',
  'our',
  'that',
  'the',
  'this',
  'to',
  'with',
  'your',
]);

/**
 * A lone token can name a record only if it is at least this long AND appears in
 * exactly ONE of the records read. Length alone is not identity: "foundation",
 * "corporate" and "application" all clear six characters and all name nothing, which
 * is precisely the category quiz this gate exists to reject. Document frequency is
 * what separates them from "Rivertown" — a word that picks out one record is a name,
 * a word spread across several is a bucket.
 */
const SOLO_TOKEN_MIN_CHARS = 6;

/** A token inside a matched two-token run has to be this long to carry the run. */
const RUN_TOKEN_MIN_CHARS = 4;

/** Lowercase, strip punctuation, collapse whitespace, split. Never throws. */
function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

/** How many records each token appears in (presence per record, not occurrences). */
function documentFrequency(records: readonly (readonly string[])[]): Map<string, number> {
  const df = new Map<string, number>();
  for (const record of records) {
    for (const token of new Set(record)) df.set(token, (df.get(token) ?? 0) + 1);
  }
  return df;
}

/**
 * Whether these tokens name one of the records: either a token that identifies
 * exactly one record, or a run of two adjacent tokens appearing in one verbatim.
 *
 * Adjacent runs rather than bag-of-words overlap, because bag-of-words passes the
 * exact failure this gate exists to catch: "Federal grant application" shares the
 * token "application" with every application row, which would read as grounded while
 * naming nothing. Two adjacent tokens ("robert wood", "healthy communities") are a
 * name; a lone shared common noun is not.
 *
 * Runs rather than whole-string containment, because both sides are truncated
 * independently — option labels at `CLARIFY_QUESTION_CAPS.labelChars`, snippets at the
 * read tool's own bound. Requiring containment would call a correctly-grounded option
 * generic whenever a title ran past either cap.
 */
function namesAnyRecord(
  tokens: readonly string[],
  records: readonly (readonly string[])[],
  df: Map<string, number>,
): boolean {
  for (const token of tokens) {
    if (token.length < SOLO_TOKEN_MIN_CHARS || STOPWORDS.has(token)) continue;
    if (df.get(token) === 1) return true;
  }
  for (let i = 0; i + 1 < tokens.length; i += 1) {
    const pair = [tokens[i], tokens[i + 1]];
    if (!pair.some((t) => t.length >= RUN_TOKEN_MIN_CHARS && !STOPWORDS.has(t))) continue;
    const joined = pair.join(' ');
    const hits = records.filter((record) => record.join(' ').includes(joined)).length;
    if (hits === 0) continue;
    // A run EVERY record shares is a bucket, not a name. Payload rows carry status
    // and type columns, so `status: in_progress` on all four applications would
    // otherwise let "the one in progress" read as naming a specific record. Only
    // applied from three records up: with one or two in hand, a run they both share
    // ("Robert Wood Johnson", across a grant and its renewal) is still a real name.
    if (records.length >= 3 && hits === records.length) continue;
    return true;
  }
  return false;
}

/** Bounds on what one turn's read payloads may contribute, so this stays cheap. */
const PAYLOAD_CAPS = { maxRecords: 40, recordChars: 240 } as const;

/** Every string value on an object, in key order, joined into one record line. */
function rowText(row: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const value of Object.values(row)) {
    if (typeof value === 'string' && value.trim().length > 0) parts.push(value.trim());
  }
  return parts.join(' ').slice(0, PAYLOAD_CAPS.recordChars);
}

/**
 * The rows a read tool actually fed back to the model, one string per row.
 *
 * This, not the citation set, is what "the records it read" means. `retrieved`
 * answers a DIFFERENT question (what can be cited), and the two diverge exactly
 * where it matters: `list_grant_applications` is not row-citable, so reading the
 * four applications yields a single coarse source reading
 * "list_grant_applications from list_grant_applications, as of ." with
 * `citation: null` and no titles in it at all. Keying the gate on citations alone
 * left it unable to fire on the one case it was built for. Verified by running the
 * real `createReadTools` over the decision-eval stub, not by reading the header
 * that says grant pipelines are coarse.
 *
 * Structural, not per-verb: any array of objects on the payload is a row set, so a
 * verb added later is covered without touching this file. Keys are ignored and only
 * string VALUES are read, so a column name ("funder", "status") can never be mistaken
 * for a record name.
 */
export function recordsFromPayload(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return [];
  const out: string[] = [];
  for (const value of Object.values(payload as Record<string, unknown>)) {
    if (!Array.isArray(value)) continue;
    for (const row of value) {
      if (out.length >= PAYLOAD_CAPS.maxRecords) return out;
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const text = rowText(row as Record<string, unknown>);
      if (text.length > 0) out.push(text);
    }
  }
  return out;
}

/**
 * The row-addressable records read this turn, as their snippet text. The SECOND
 * source of records, unioned with `recordsFromPayload` by the loop: a citable verb
 * (`list_active_programs`) puts the row's own label here, which is cleaner than the
 * payload line, while a coarse verb puts nothing here at all.
 *
 * `citation: null` is excluded on purpose: those are the coarse framing lines a read
 * degrades to when it returned no id-bearing row ("No active programs found"), plus
 * the baseline identity line. Framing is not a record the user could have meant, so
 * counting it would make an empty workspace look like a namable one and turn every
 * legitimate category question into a bounce.
 */
export function namedRecordsFrom(retrieved: readonly RetrievedSource[]): string[] {
  const out: string[] = [];
  for (const source of retrieved) {
    // An `aggregate` snippet is a read's rendered figures, not one record a
    // person could have meant, so it never counts as a nameable record.
    if (!source.citation || source.citation.kind === 'aggregate') continue;
    const snippet = source.snippet.trim();
    if (snippet.length > 0) out.push(snippet);
  }
  return out;
}

/**
 * Whether at least one clarify option names one of the records read this turn.
 *
 * Returns TRUE (grounded, no bounce) when no named records exist, which is the
 * fail-soft direction: with nothing to name, a category question is the only question
 * available and refusing it would leave the user with no question at all.
 */
export function isClarifyGrounded(
  questions: readonly PhilV3ClarifyQuestion[],
  namedRecords: readonly string[],
): boolean {
  // Ablated (eval only, ablation.ts): no gate, so every clarify set reads as grounded.
  if (isAblated('clarify_grounding')) return true;
  if (namedRecords.length === 0) return true;
  if (questions.length === 0) return true;
  const records = namedRecords.map((r) => tokenize(r));
  const df = documentFrequency(records);
  for (const question of questions) {
    for (const option of question.options) {
      // Label AND description, matching how `gradeAskGrounding` scores the same
      // property in the decision eval: a real title in the one-line description is
      // still the user being shown a real record.
      for (const text of [option.label, option.description ?? '']) {
        const tokens = tokenize(text);
        if (tokens.length === 0) continue;
        if (namesAnyRecord(tokens, records, df)) return true;
      }
    }
  }
  return false;
}

/**
 * Guard for compound org-discovery or import requests ("learn what we do and create
 * programs", "import our existing programs from our 990"): those need workspace reads
 * before asking or staging, so they are NOT simple net-new creation turns.
 */
const COMPOUND_DISCOVERY_OR_IMPORT_RE =
  /\b(?:learn|find\s+out|research|look\s+up|review|check|import)\b[\s\S]{0,80}\b(?:what\s+we\s+do|about\s+us|our\s+org(?:anization)?|our\s+mission|our\s+work|existing|website|990)\b/i;

/**
 * Net-new creation intent for entities that do not yet exist in the database
 * (event, campaign, program, goal, vendor, donor, volunteer). Excludes document
 * deliverables about existing records (e.g. "create a donor brief", "create a
 * program report", "create a vendor 1099") via the trailing negative lookahead.
 */
const NET_NEW_CREATION_RE =
  /\b(?:create|start|set\s*up|setup|spin\s*up|add|launch|plan|host|organize|make|build|register|onboard)\s+(?:a\s+|an\s+|one\s+|some\s+|our\s+|the\s+)?(?:new\s+|net-?new\s+)?(?:[a-z0-9-]+\s+){0,3}(?:events?|galas?|fundraiser\s+dinners?|community\s+nights?|benefit\s+concerts?|auctions?|campaigns?|programs?|goals?|vendors?|contractors?|donors?|volunteers?)\b(?!\s+(?:brief|report|summary|list|email|letter|appeal|thank|stewardship|1099|budget|audit)\b)/i;

/**
 * True when the user is asking to create a net-new workspace record (event,
 * campaign, program, goal, vendor, donor, or volunteer) rather than querying or
 * modifying an existing record. Pure.
 */
export function isNetNewCreationTurn(message: string): boolean {
  const trimmed = message.trim();
  if (trimmed.length === 0) return false;
  if (COMPOUND_DISCOVERY_OR_IMPORT_RE.test(trimmed)) return false;
  return NET_NEW_CREATION_RE.test(trimmed);
}

/**
 * Whether an `ask_clarifying_questions` call arrived before the model consulted
 * any workspace read tool on an org-factual turn with available read budget.
 */
export function shouldRequireReadBeforeClarify(args: {
  readonly questions: readonly PhilV3ClarifyQuestion[];
  readonly consultedCount: number;
  readonly availableReadToolsCount: number;
  readonly hasReadsLeft: boolean;
  readonly turnClass: 'capability' | 'general' | 'org_factual';
  readonly userMessage?: string;
}): boolean {
  if (isAblated('clarify_grounding')) return false;
  if (args.questions.length === 0) return false;
  if (args.userMessage && isNetNewCreationTurn(args.userMessage)) return false;
  if (args.turnClass !== 'org_factual') return false;
  if (args.consultedCount > 0) return false;
  if (args.availableReadToolsCount === 0 || !args.hasReadsLeft) return false;
  return true;
}

/**
 * Evaluate a well-formed clarify set and return the bounce note (`READ_BEFORE_CLARIFY_NOTE`
 * or `GENERIC_CLARIFY_NOTE`), or `null` when the clarify set may finalize the turn.
 */
export function clarifyBounceNote(args: {
  readonly enabled: boolean;
  readonly alreadyBounced: boolean;
  readonly questions: readonly PhilV3ClarifyQuestion[];
  readonly consultedCount: number;
  readonly availableReadToolsCount: number;
  readonly hasReadsLeft: boolean;
  readonly turnClass: 'capability' | 'general' | 'org_factual';
  readonly namedRecords: readonly string[];
  readonly userMessage?: string;
}): string | null {
  if (!args.enabled || args.alreadyBounced || args.questions.length === 0) return null;
  if (args.userMessage && isNetNewCreationTurn(args.userMessage)) return null;
  if (shouldRequireReadBeforeClarify(args)) return READ_BEFORE_CLARIFY_NOTE;
  if (!isClarifyGrounded(args.questions, args.namedRecords)) return GENERIC_CLARIFY_NOTE;
  return null;
}
