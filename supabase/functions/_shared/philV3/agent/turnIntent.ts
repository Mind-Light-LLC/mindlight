/**
 * Turn intent diagnostic helpers (`read` vs `act`) and unified-loop staging posture.
 *
 * Tool visibility in the unified ReAct loop is governed strictly by staff
 * `recordAccess` permissions, `autonomyAllowsProposalTools`, and kill-switch
 * flags, never by punctuation or bare-verb regexes. `turnMayStage` therefore
 * returns `true` for every turn so questions such as "Can we categorize those
 * three uncoded QuickBooks expenses?" or "What would an LOI for Sierra Ridge
 * look like?" always retain the specialist and staging tools the caller is
 * authorized to use.
 *
 * Pure. No I/O. No `any`. No em dashes.
 */

/** What the turn asks for. */
export type TurnIntent = 'read' | 'act';

/**
 * Words that open a question even without a question mark. Only wh-words and
 * explicit read verbs: an auxiliary opener ("do", "is", "have") is ambiguous
 * without the mark ("do it", "have a look"), so an auxiliary-led question counts
 * only when it ends in "?". `can you` / `could you` are absent for the same
 * reason: "can you draft an LOI" is a request, and the make-verb rule decides it.
 */
const QUESTION_OPENER_RE =
  /^(?:(?:hey|hi|ok|okay|so|and|phil)[,\s]+)*(?:what|what's|whats|which|who|whose|whom|when|where|why|how|any|tell me|show me|list)\b/;

/**
 * Make or change verbs, in their REQUEST form only: a bare verb, never its
 * progressive or past form. "How many grants are we drafting?" describes work
 * under way and must stay a read; "Draft the Sierra Ridge narrative" asks for
 * one. Word-bounded, so "drafting", "drafted" and "drafts" never match `draft`.
 */
const MAKE_OR_CHANGE_VERBS: readonly string[] = [
  'draft',
  'write',
  'rewrite',
  'prepare',
  'create',
  'make',
  'build',
  'generate',
  'compose',
  'update',
  'change',
  'edit',
  'revise',
  'fix',
  'rename',
  'send',
  'email',
  'submit',
  'record',
  'log',
  'add',
  'set up',
  'setup',
  'seed',
  'stage',
  'propose',
  'allocate',
  'assign',
  'schedule',
  'approve',
  'categorize',
  'categorise',
  'code',
  'move',
  'delete',
  'remove',
  'archive',
  'mark',
  'thank',
  'reply',
  'respond',
  'assemble',
  'put together',
  'pull together',
];

const MAKE_OR_CHANGE_RE = new RegExp(
  `\\b(?:${MAKE_OR_CHANGE_VERBS.map((verb) => verb.replace(/\s+/g, '\\s+')).join('|')})\\b`,
);

/**
 * "get <object> ready", as a request ("can you get the board package ready for
 * Thursday?"). Bounded to at most four words between the two, so it names one
 * object and never spans unrelated clauses. Request form only, like the verbs
 * above: "getting it ready" does not match.
 */
const GET_READY_RE = /\bget\s+(?:[\w'-]+\s+){1,4}?ready\b/;

/** Lowercase, straighten quotes, collapse whitespace. */
function fold(text: string): string {
  return text.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
}

/** True when the message is phrased as a question (a mark or an opener). */
export function isPhrasedAsQuestion(text: string): boolean {
  if (typeof text !== 'string') return false;
  const folded = fold(text);
  if (folded.length === 0) return false;
  return folded.endsWith('?') || QUESTION_OPENER_RE.test(folded);
}

/** True when the message asks for something to be made or changed. */
export function asksToMakeOrChange(text: string): boolean {
  if (typeof text !== 'string') return false;
  const folded = fold(text);
  return MAKE_OR_CHANGE_RE.test(folded) || GET_READY_RE.test(folded);
}

/**
 * Classify one user message. `read` only when it is a question and names no
 * make or change verb; otherwise `act`. Pure; never throws.
 */
export function classifyTurnIntent(text: string): TurnIntent {
  if (!isPhrasedAsQuestion(text)) return 'act';
  return asksToMakeOrChange(text) ? 'act' : 'read';
}

/**
 * Whether a turn may offer drafting and staging tools to the ReAct loop.
 * Always `true`: tool access is scoped by `recordAccess` and workspace autonomy
 * policy rather than brittle question-mark regexes.
 */
export function turnMayStage(_text: string): boolean {
  return true;
}
