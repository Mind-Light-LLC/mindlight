/**
 * The report-artifact guard shared by the earlier-registered grant skills.
 *
 * The report RECIPES declare 'progress report' / 'grant report' / 'funder report' /
 * 'report to our funder' as their own contexts, but they register in the late recipe
 * wave, while `grant_draft` (2nd) and `grant_search` (13th) both fire on a single
 * generic substring: grant_draft on a draft verb plus any one grant-context word
 * (the list includes the bare word 'funder'), and grant_search on a bare 'funder'
 * with no verb required. Under first-match routing, either one swallowed a report
 * request that merely mentioned a funder, so "write a progress report for our funder"
 * drafted a whole grant application instead.
 *
 * The rule this encodes: a SPECIFIC two-word artifact beats a GENERIC one-word
 * context, whatever the registration order. Both broad predicates consult this guard
 * and stand down, so the specific owner takes the turn.
 *
 * Naming an artifact is not the same as asking for a new application: the recipes keep
 * their own `standDownWhen` guards ('grant application', 'apply for', 'new grant',
 * 'proposal'), so a genuine new-application ask still reaches the grant skills.
 *
 * Pure. No I/O. No `any`. No em dashes.
 */

import { foldForKeyword } from './keywordFold.ts';

/**
 * A named report artifact the report recipes own. Matched on the FOLDED text, so
 * hyphenation and list commas cannot slip a request past the guard.
 */
const REPORT_ARTIFACT_RE =
  /\b(?:progress|grant|funder|impact|annual|quarterly)\s+report\b|\breport\s+(?:to|for)\s+(?:our\s+)?funder\b/i;

/**
 * True when the message names a report artifact owned by a report recipe. Broad,
 * earlier-registered grant predicates call this and stand down. Pure; never throws.
 */
export function namesReportArtifact(text: string): boolean {
  return REPORT_ARTIFACT_RE.test(foldForKeyword(text));
}
