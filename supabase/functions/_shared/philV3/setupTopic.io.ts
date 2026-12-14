/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DID THE USER BRING THEIR OWN TOPIC?
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Pure and side-effect free. This is the first and strongest of the three
 * silences in `setupInterview.io.ts`: setup never interrupts a question, because
 * a product that redirects you to its own onboarding when you asked about a
 * grant deadline is not a colleague.
 *
 * THE BIAS IS DELIBERATE AND IT IS TOWARD SILENCE. The two errors are not
 * symmetric. Reading a real question as an opener means Phil talks over
 * somebody, which is the exact failure the whole guided-setup design exists to
 * prevent. Reading an opener as a real question means Phil says nothing about
 * setup this turn and raises the rung on the next visit, which costs a day and
 * nobody notices. So the rule is: TRUE unless the message is recognizably an
 * opener, and the recognition is a CLOSED LIST rather than a cleverness.
 *
 * What counts as an opener is narrow on purpose:
 *   - greetings ("hi", "hey Phil", "good morning")
 *   - acknowledgements ("ok", "thanks", "got it", "sounds good")
 *   - messages that hand the floor BACK to Phil ("what should I do",
 *     "where do I start"). These read as questions but they are not the user's
 *     topic; they are a request for one, which is precisely when setup may take
 *     the floor.
 *
 * Note that a question mark is NOT a signal here. "What should I do?" carries
 * one and is an opener; "our fiscal year runs July to June" carries none and is
 * a real answer. The closed list decides, and everything else defaults to TRUE.
 *
 * No em dashes. No `any`. No cross-runtime import.
 */

/**
 * Reduce a message to a comparable form: lowercase, punctuation and emoji
 * flattened to spaces, whitespace collapsed. "Hi, Phil!" and "hi phil" become
 * the same string, and "What's next?" becomes "whats next".
 */
function normalizeMessage(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Whole messages that are openers, greetings, or acknowledgements. Exact match
 * after normalization, so this list can never accidentally swallow a longer
 * message that merely contains one of these phrases.
 */
const OPENER_MESSAGES: ReadonlySet<string> = new Set([
  // Greetings.
  'hi',
  'hey',
  'hello',
  'yo',
  'hiya',
  'howdy',
  'hi phil',
  'hey phil',
  'hello phil',
  'hi there',
  'hey there',
  'good morning',
  'good afternoon',
  'good evening',
  'morning',
  'afternoon',
  'evening',
  'im back',
  'back again',
  // Acknowledgements. Nothing here asks for anything.
  'ok',
  'okay',
  'k',
  'sure',
  'yes',
  'yeah',
  'yep',
  'no',
  'nope',
  'got it',
  'gotcha',
  'understood',
  'makes sense',
  'sounds good',
  'sounds great',
  'fair enough',
  'no worries',
  'thanks',
  'thank you',
  'thanks phil',
  'thx',
  'ty',
  'cheers',
  'nice',
  'cool',
  'great',
  'perfect',
  'awesome',
  'done',
  'right',
  // Handing the floor back. These are shaped like questions and are not topics.
  'what should i do',
  'what should i do next',
  'what should i do first',
  'what do i do',
  'what do i do next',
  'what do we do next',
  'what now',
  'what next',
  'whats next',
  'whats first',
  'where do i start',
  'where should i start',
  'where do i begin',
  'where do we start',
  'how do i start',
  'how do we start',
  'what can you do',
  'what can you help with',
  'what can you help me with',
  'how can you help',
  'what should we work on',
  'anything for me',
  'anything i should know',
  'any updates',
  'whats up',
  'how are you',
  'you there',
  'are you there',
  'help',
  'start',
  'begin',
  'lets go',
  'im here',
]);

/**
 * Tokens that appear ONLY in greetings and acknowledgements. A short message
 * built entirely from these ("hi again", "no thanks", "ok great") is still an
 * opener even though the exact phrasing is not on the list above. Kept small:
 * every word here must be one that cannot carry a topic on its own.
 */
const OPENER_TOKENS: ReadonlySet<string> = new Set([
  'hi',
  'hey',
  'hello',
  'yo',
  'phil',
  'there',
  'again',
  'im',
  'back',
  'good',
  'morning',
  'afternoon',
  'evening',
  'ok',
  'okay',
  'k',
  'sure',
  'yes',
  'yeah',
  'yep',
  'no',
  'nope',
  'thanks',
  'thank',
  'you',
  'thx',
  'ty',
  'cheers',
  'nice',
  'cool',
  'great',
  'perfect',
  'awesome',
  'done',
  'right',
  'and',
  'so',
]);

/** Longest all-opener-token message still read as an opener. */
const OPENER_TOKEN_RUN_MAX = 4;

/**
 * True when the user's message is a question or a task of their own, in which
 * case setup yields for the turn. False ONLY for openers, greetings, and
 * acknowledgements.
 *
 * An empty or whitespace-only message is FALSE: nothing was said, so nothing was
 * brought, and the turn is the same situation as walking in and saying hello.
 */
export function userBroughtTheirOwnTopic(text: string | null | undefined): boolean {
  const normalized = normalizeMessage(text ?? '');
  if (normalized === '') return false;
  if (OPENER_MESSAGES.has(normalized)) return false;

  const tokens = normalized.split(' ');
  if (tokens.length <= OPENER_TOKEN_RUN_MAX && tokens.every((t) => OPENER_TOKENS.has(t))) {
    return false;
  }

  // Everything else is the user's own topic. This is the branch that keeps Phil
  // from talking over somebody, so it is the default rather than the exception.
  return true;
}
