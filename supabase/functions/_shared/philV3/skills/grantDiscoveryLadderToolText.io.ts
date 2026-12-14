/**
 * The discovery ladder as MODEL-FACING text (Edge / Deno runtime).
 *
 * When Phil calls the live grant lookup as an in-turn tool (`find_grants_live`),
 * the model writes the reply from the tool's text, not from the cards. The
 * user-facing mirror (`renderDiscoveryLadderText`) gives fact lines for the
 * primary pick only and deliberately names no URLs, so a reply written from it
 * could only be accurate about one grant. This renderer gives the same fact lines
 * for EVERY recommended pick, plus eligibility, geography, what the page did not
 * state, and the source page, so the written reply can be right about each one.
 *
 * Only what the page actually stated: every line is omitted when its fact is
 * absent, never filled with a guess. Ruled-out entries come last so a length cap
 * trims them before it trims a recommendation.
 *
 * Pure module: no Deno, no DB, no fetch. No `any`. No em dashes.
 */

import { factLines, thesisFor } from './grantDiscoveryLadderBlocks.io.ts';
import { detailLines } from './grantDiscoveryDetails.io.ts';
import type { DiscoveryLadder, OrgFitProfile, RankedCandidate } from './grantDiscoveryLadder.io.ts';

/** Every stated fact for one pick, one per line. */
function toolPickLines(heading: string, candidate: RankedCandidate, org: OrgFitProfile): string[] {
  const { facts, row } = candidate;
  const lines: string[] = [`${heading}: ${row.funderName}, ${row.title}.`];
  lines.push(`Why: ${thesisFor(candidate, org)}`);
  lines.push(...factLines(candidate));
  if (facts.eligibleApplicantTypes.length > 0) {
    lines.push(`Eligible applicants: ${facts.eligibleApplicantTypes.join(', ')}`);
  }
  if (facts.geographies.length > 0) lines.push(`Geography: ${facts.geographies.join(', ')}`);
  if (facts.focusAreas.length > 0) lines.push(`Focus areas: ${facts.focusAreas.join(', ')}`);
  if (facts.invitationOnly === true) lines.push('Invitation only: the page says so');
  lines.push(...detailLines(facts.details));
  if (candidate.unknowns.length > 0) {
    lines.push(`Not stated on the page: ${candidate.unknowns.join(', ')}`);
  }
  if (row.applicationUrl.trim().length > 0) lines.push(`Source: ${row.applicationUrl.trim()}`);
  return lines;
}

/** The whole ladder for the model: every pick with its facts, then the exclusions. */
export function renderDiscoveryLadderToolText(ladder: DiscoveryLadder, org: OrgFitProfile): string {
  const sections: string[] = [];
  if (ladder.primary) sections.push(toolPickLines('Apply to', ladder.primary, org).join('\n'));
  for (const candidate of ladder.parallel) {
    sections.push(toolPickLines('File in parallel', candidate, org).join('\n'));
  }
  if (ladder.ruledOut.length > 0) {
    sections.push(['Ruled out:', ...ladder.ruledOut.map((entry) => entry.sentence)].join('\n'));
  }
  return sections.join('\n\n');
}
