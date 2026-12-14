/**
 * Owned-records intent: does the message ask about THIS organization's own
 * records, rather than asking to discover something new?
 *
 * WHY THIS EXISTS. Verified live against deployed Phil on 2026-07-30:
 *
 *   "What grant applications do we currently have open, and which deadline
 *    is soonest?"                                    -> grant_search
 *   "Which funders have we already applied to, and how much did we request
 *    from each?"                                     -> grant_search
 *
 * Both are questions about the org's OWN pipeline. Both were answered by the
 * EXTERNAL opportunity discovery skill, which returned 25 unrelated grants in
 * about half a second while the org had one real open application.
 *
 * Two enumeration bugs caused it, and they are the same bug twice:
 *   - a bare `funder` returns true with no verb required at all
 *     (grantSearch.ts:166), so any sentence mentioning funders is discovery.
 *     This is what took "which funders have we already applied to".
 *   - the selector branch (grantSearch.ts:171) fires on `grant(s)` plus any of
 *     what / which, so ANY question mentioning grants is discovery. This is the
 *     wider hole, and it is what took the other three.
 *
 * CORRECTED 2026-08-02. This header previously blamed `open` being a literal
 * GRANT_DISCOVERY_VERB entry for the "do we have open" case. That is false and
 * worth recording rather than quietly deleting, because it would send the next
 * reader to prune the wrong list: the entry is `'open '` WITH A TRAILING SPACE
 * and the real sentence reads "have open, and which", so it never matched.
 * Verified by executing the predicate, not by reading it.
 *
 * `bars.json` already recorded this lesson from the 2026-07-29 convergence:
 * the root cause of eleven routing failures was "first-match keyword routing
 * over enumerated phrase lists: cross products of verbs x determiners x nouns
 * with cells missing", and the fix was "matching the shape rather than the
 * enumeration". The existing grant guard (GRANT_READ_STATUS_INTENT_RE,
 * deps.ts:188) is still an enumeration of twelve phrases, and neither failing
 * question matches any of them.
 *
 * THE SHAPE. Ownership is not a vocabulary, it is a grammatical relationship:
 * first person, plus a retrospective act, a progressive act, or a noun that
 * only exists once a record does, and crucially NOT a forward-looking modal.
 *
 *   "which funders have we already APPLIED to"   past act        -> ours
 *   "what grants ARE WE WORKING ON"              progressive act -> ours
 *   "what APPLICATIONS do we have open"          record noun     -> ours
 *   "which funders SHOULD WE APPROACH next"      forward modal   -> discovery
 *   "find grants WE SHOULD APPLY for"            forward modal   -> discovery
 *
 * The forward-modal exclusion is what keeps this from swallowing discovery:
 * "should we" and "we should" are the strongest available signal that the user
 * is asking about something they do not have yet.
 *
 * Pure. No I/O. No `any`. No em dashes.
 */

import { foldForKeyword } from './keywordFold.ts';

/**
 * First person. The org talking about itself. Without this every clause below
 * would fire on a generic question ("what applications are due in June?").
 */
const FIRST_PERSON_RE = /\b(we|our|ours|us|my|mine|i)\b/;

/**
 * Forward-looking intent: a modal bound to the speaker. This WINS over every
 * ownership cue below, because "which funders should we approach next" names
 * funders and says "we" while being unambiguously about what does not exist
 * yet. Both orders occur naturally, so both are matched.
 */
const FORWARD_INTENT_RE =
  /\b(?:(?:should|shall|could|can|might|would|will|ought to)\s+(?:we|i)\b|(?:we|i)\s+(?:should|shall|could|might|would|will|ought to)\b)/;

/**
 * Past-tense acts. Safe to match directly after the speaker ("we applied"),
 * because the tense itself carries the retrospection.
 */
const PAST_ACT = 'applied|submitted|requested|sent|won|received|asked|pitched';

/**
 * Bare forms, valid ONLY after an auxiliary that already carries the tense
 * ("did we send", "have we applied"). They are deliberately kept out of the
 * bare-speaker branch below: "we apply for federal grants" is a present-tense
 * habit, not a claim about an existing record, and treating it as ownership
 * would start capturing discovery.
 */
const BARE_ACT = 'apply|submit|request|send|win|receive|ask|pitch';

/**
 * A retrospective act by the speaker, in either English shape:
 *   auxiliary + speaker + verb   "did we send", "have we already applied"
 *   speaker + past verb          "we applied", "we requested"
 * Up to two words may sit between the speaker and the verb, which covers the
 * adverbs people actually use ("already", "successfully", "not yet").
 */
const RETROSPECTIVE_ACT_RE = new RegExp(
  `\\b(?:` +
    `(?:have|has|had|did)\\s+(?:we|i)\\s+(?:\\w+\\s+){0,2}?(?:${PAST_ACT}|${BARE_ACT})` +
    `|(?:we|i)\\s+(?:\\w+\\s+){0,2}?(?:${PAST_ACT})` +
    `)\\b`,
);

/**
 * Progressive acts: work already under way on something that exists.
 *
 * WHY THIS IS SEPARATE from the retrospective branch above. "have we applied"
 * is past tense, and the tense itself carries the ownership. "are we working
 * on" is present, so the ownership comes from the ASPECT instead: you cannot
 * already be working on, or waiting on, a thing you have not started.
 *
 * The 2026-07-30 shape rules covered retrospection and record nouns but not
 * this, and the gap was not theoretical. "hey what grants are we working on
 * currently" reached external discovery at 19:38:39Z on 2026-07-30, six minutes
 * before the fix that corrected its two siblings deployed. It names no owned
 * record noun and performs no past act, so every gate missed it and the
 * "what/which + grants" branch in grantSearch took it.
 *
 * Safe to widen here precisely because FORWARD_INTENT_RE is tested FIRST and
 * wins: "which grants should we be working on" is discovery, and stays
 * discovery. Deliberately minimal; every phrase below presupposes a record that
 * already exists, so none of them has a findable reading.
 */
const IN_FLIGHT_ACT = 'working on|waiting on|waiting to hear|drafting|writing|preparing';

/**
 * A speaker-bound progressive act, in either English shape:
 *   auxiliary + speaker + verb   "are we working on"
 *   speaker + auxiliary + verb   "we are working on", "we're waiting on"
 * The same two-word gap as the retrospective rule, covering the adverbs people
 * actually use ("still", "currently").
 */
const IN_FLIGHT_ACT_RE = new RegExp(
  `\\b(?:` +
    `(?:are|is)\\s+(?:we|i)\\s+(?:\\w+\\s+){0,2}?(?:${IN_FLIGHT_ACT})` +
    `|(?:we|i)(?:'re|\\s+are)\\s+(?:\\w+\\s+){0,2}?(?:${IN_FLIGHT_ACT})` +
    `)`,
);

/**
 * A COUNT asked in the first person. "How many open grants do we have?" and
 * "How many grants are we drafting?" (2026-09-23, both sent to the live web scan
 * in production) count records the org holds: you cannot count what you have
 * not found yet. The first-person gate above still applies, and a forward modal
 * still wins, so "how many grants could we apply for" stays discovery.
 */
const COUNT_OF_OURS_RE = /\bhow many\b/;

/**
 * Nouns that presuppose an existing record. An "opportunity" can be found; an
 * "application" has to have been created. `deadline` is included because a
 * deadline the org tracks belongs to a record it already holds.
 */
const OWNED_RECORD_NOUNS: readonly string[] = [
  'application',
  'applications',
  'submission',
  'submissions',
  'allocation',
  'allocations',
  'allocated',
  'deadline',
  'deadlines',
  'award',
  'awards',
  'awarded',
  'pipeline',
  'renewal',
  'renewals',
  'report due',
  'reporting deadline',
];

/**
 * Nouns that name an instantiated record rather than a findable thing, with NO
 * first-person requirement.
 *
 * An "opportunity" can be discovered; an "application" has to have been created
 * by someone. This matters because grant discovery physically cannot answer
 * about applications: it reads `grant_opportunities` and has no access to
 * `nonprofit_grant_applications` at all. So "How many grant applications are in
 * draft right now?" is unanswerable by that skill regardless of who is asking,
 * which is why this predicate does not look for "we" or "our".
 *
 * Kept separate from `matchesOwnedRecordsIntent` because the semantics differ:
 * that one asks "is this about US", this one asks "is this about a record that
 * EXISTS". A caller usually wants both.
 */
const EXISTING_RECORD_NOUNS: readonly string[] = [
  'application',
  'applications',
  'submission',
  'submissions',
  'allocation',
  'allocations',
  'allocated',
];

/**
 * True when the message names a record that must already exist. Pure; never
 * throws. Deliberately narrow: only nouns with no findable reading.
 */
export function namesExistingRecordNoun(text: string): boolean {
  if (typeof text !== 'string' || text.trim() === '') return false;
  const folded = foldForKeyword(text);
  return EXISTING_RECORD_NOUNS.some((noun) => folded.includes(noun));
}

/**
 * True when the message asks about records this organization already has.
 *
 * Deliberately conservative: a forward-looking modal disqualifies the message
 * outright, so the failure direction is "treated as discovery", which is
 * today's behavior. Pure; never throws.
 */
export function matchesOwnedRecordsIntent(text: string): boolean {
  if (typeof text !== 'string' || text.trim() === '') return false;
  const folded = foldForKeyword(text);

  if (!FIRST_PERSON_RE.test(folded)) return false;
  // A forward modal beats every ownership cue. "Which funders should we
  // approach next" is discovery no matter how many owned nouns follow it.
  if (FORWARD_INTENT_RE.test(folded)) return false;

  if (RETROSPECTIVE_ACT_RE.test(folded)) return true;
  if (IN_FLIGHT_ACT_RE.test(folded)) return true;
  if (COUNT_OF_OURS_RE.test(folded)) return true;
  return OWNED_RECORD_NOUNS.some((noun) => folded.includes(noun));
}

/** Interrogatives that SELECT across a set rather than asking about one thing. */
const SELECTOR_RE = /\b(which|how many|what)\b/;

/** Plural record nouns. Singular forms are deliberately absent. */
const PLURAL_RECORD_NOUNS: readonly string[] = [
  'applications',
  'submissions',
  'proposals',
  'grants',
];

/**
 * True when the message selects across MANY records rather than naming one.
 *
 * Skills that operate on a single row (a readiness review, a submit) cannot
 * answer "which of them", however well their vocabulary matches. This is an
 * arity guard, not an intent guard: "Is my grant application ready?" is a
 * question AND a legitimate single-record request, so a leading-interrogative
 * test would be wrong here. Pure; never throws.
 */
export function spansMultipleRecords(text: string): boolean {
  if (typeof text !== 'string' || text.trim() === '') return false;
  const folded = foldForKeyword(text);
  if (!SELECTOR_RE.test(folded)) return false;
  return PLURAL_RECORD_NOUNS.some((noun) => folded.includes(noun));
}
