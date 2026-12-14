/**
 * Phil WRITE-skill intent guards (Edge / Deno runtime). Pure; no I/O, no `any`.
 *
 * Every `commits_on_approve` skill routes on a VERB (`submit`, `update the mission`,
 * `we were declined`). The registry's predicates find those verbs with
 * `String.includes`, which cannot tell a COMMAND from a QUESTION: a bare `'submit'`
 * is also found inside `"submitted"`, so "Has the Ford grant been submitted yet?"
 * matched the submit verb, entered the WRITE skill, found no application in context,
 * and answered "I could not find that grant application to submit."
 *
 * This module is the single standdown those skills share: a question about STATE
 * falls through to the aware `assist` loop, which can actually read the rows and
 * answer it. Proven dead-end phrasings (2026-07-16 bug hunt):
 *   - "Has the Ford grant been submitted yet?"  -> grant_submit
 *   - "Why do you think we were declined?"      -> grant_outcome
 *   - "Should we update the mission this year?" -> mission_edit
 *
 * No em dashes.
 */

/**
 * Leading interrogatives that ASK ABOUT state. Anchored to the start of the message
 * on purpose.
 *
 * `can` / `could` / `would` / `will` / `please` are deliberately ABSENT: "Can you
 * submit the Ford grant?" is a polite COMMAND and MUST keep routing to its write
 * skill. That is also why this is not a blanket "ends with a question mark" test,
 * which would break every polite write request in the product.
 */
const STATE_QUESTION_PATTERNS: readonly RegExp[] = [
  /^(has|have|had)\b/,
  /^(was|were)\b/,
  /^(is|are)\b/,
  /^(do|does|did)\b/,
  /^(when|why|which|what|who|where|how)\b/,
  /^should\b/,
];

/**
 * True when the message ASKS ABOUT a state rather than COMMANDING a change, so a
 * write skill should stand down and let `assist` ground the answer. Pure; never
 * throws; false for blank input (a blank message commands nothing, but it is also
 * not a question, and the caller's verb check will have already failed).
 */
export function isStateQuestion(text: string): boolean {
  const lower = text.trim().toLowerCase();
  if (lower.length === 0) return false;
  return STATE_QUESTION_PATTERNS.some((pattern) => pattern.test(lower));
}
