/**
 * Render the discovery ladder into envelope blocks and plain text
 * (Edge / Deno runtime).
 *
 * The shape here is the deliverable. A director should be able to read the first
 * two sections and stop:
 *
 *   Grounding      what we matched against, so the reader can check our premise
 *   Apply to       one pick, with the specific overlaps that make it the sharpest
 *   File in parallel   the others worth doing now, and whether order matters
 *   Ruled out      each with the disqualifier, so the time is saved not spent
 *   What we could not confirm   the unknowns, named
 *
 * Every claim traces to a signal computed in `grantDiscoveryLadder.io.ts`, and
 * every row still carries the `web` citation the verifier attached, so the
 * recommendation is auditable back to the page it came from.
 *
 * Pure module: no Deno, no DB, no fetch. No `any`. No em dashes.
 */

import type { PhilV3Block } from '../envelope.ts';
import { renderProofLine } from './grantFoundationProof.io.ts';
import { grantCardDetailData } from './grantDiscoveryCardData.io.ts';
import {
  formatPlaceName,
  type CandidateFacts,
  type DiscoveryLadder,
  type OrgFitProfile,
  type RankedCandidate,
} from './grantDiscoveryLadder.io.ts';

/** Money as a reader would say it: "$250,000", or "$100,000 to $300,000". */
export function formatAmountRange(facts: CandidateFacts): string | null {
  const money = (value: number) => `$${Math.round(value).toLocaleString('en-US')}`;
  if (facts.amountMin !== null && facts.amountMax !== null) {
    return facts.amountMin === facts.amountMax
      ? money(facts.amountMax)
      : `${money(facts.amountMin)} to ${money(facts.amountMax)}`;
  }
  if (facts.amountMax !== null) return `up to ${money(facts.amountMax)}`;
  if (facts.amountMin !== null) return `from ${money(facts.amountMin)}`;
  return null;
}

function formatResponse(facts: CandidateFacts): string | null {
  if (facts.responseDays === null) return null;
  if (facts.responseDays % 30 === 0 && facts.responseDays >= 60) {
    return `about ${facts.responseDays / 30} months`;
  }
  if (facts.responseDays % 7 === 0 && facts.responseDays >= 14) {
    return `about ${facts.responseDays / 7} weeks`;
  }
  return `about ${facts.responseDays} days`;
}

/** The fact lines under a pick. Only what the page actually stated. */
export function factLines(candidate: RankedCandidate): string[] {
  const { facts, row } = candidate;
  const lines: string[] = [];
  const amount = formatAmountRange(facts);
  if (amount) lines.push(`Amount: ${amount}`);
  lines.push(`Deadline: ${facts.rolling === true ? 'none, rolling year round' : row.deadline}`);
  if (facts.matchPercent !== null) lines.push(`Match required: ${facts.matchPercent}% cash`);
  if (facts.askFormat) lines.push(`Ask: ${facts.askFormat}`);
  const response = formatResponse(facts);
  if (response) lines.push(`Response: ${response}`);
  if (candidate.proof) lines.push(`Filing: ${renderProofLine(candidate.proof)}`);
  return lines;
}

/**
 * The thesis: why THIS one, in the org's own terms.
 *
 * When no signal fired we say so rather than inventing a rationale. "It is the
 * only thing we could verify" is a weaker recommendation but a true one, and the
 * reader can tell the difference.
 */
export function thesisFor(candidate: RankedCandidate, org: OrgFitProfile): string {
  if (candidate.signals.length === 0) {
    return (
      `This is the strongest thing the scan could verify for ${org.label}, but the page did not ` +
      'state enough for us to argue it is a sharp fit. Read it before committing time.'
    );
  }
  const [first, ...rest] = candidate.signals;
  const tail = rest.length > 0 ? ` It also ${rest.join(', and ')}.` : '';
  return `${candidate.row.funderName} ${first}.${tail}`;
}

function pickBlock(candidate: RankedCandidate, org: OrgFitProfile, heading: string): PhilV3Block[] {
  const amount = formatAmountRange(candidate.facts) ?? 'Not stated';
  const eligibilityParts: string[] = [];
  if (candidate.facts.eligibleApplicantTypes.length > 0) {
    eligibilityParts.push(candidate.facts.eligibleApplicantTypes.join(', '));
  }
  if (candidate.facts.geographies.length > 0) {
    eligibilityParts.push(candidate.facts.geographies.join(', '));
  }
  const fit = heading === 'Apply to' && candidate.signals.length > 0 ? 'Strong' : 'Possible';
  return [
    {
      kind: 'card',
      card: {
        id: `grant-opportunity-${candidate.row.urlKey}`,
        kind: 'grant_opportunity',
        title: candidate.row.funderName,
        data: {
          program: candidate.row.title,
          fit,
          deadline: candidate.facts.rolling === true ? 'Rolling' : candidate.row.deadline,
          amount,
          matchRequired:
            candidate.facts.matchPercent === null
              ? 'Not stated'
              : candidate.facts.matchPercent + '% cash',
          askFormat: candidate.facts.askFormat || 'Not stated',
          responseTime: formatResponse(candidate.facts) ?? 'Not stated',
          eligibility: eligibilityParts.join(' · ') || 'Not stated',
          whyMatch: thesisFor(candidate, org),
          missing:
            candidate.unknowns.length > 0
              ? candidate.unknowns.join(', ')
              : 'No material gaps found on the cited page. Confirm the deadline before applying.',
          sourceUrl: candidate.row.applicationUrl,
          // Additive (2026-10-05): the live lookup's deterministic score and its reason.
          ...(candidate.row.lookup
            ? { rankScore: candidate.row.lookup.score, rankReason: candidate.row.lookup.reason }
            : {}),
          // Additive (2026-10-06): separate fields and the stated fine print.
          ...grantCardDetailData(candidate),
        },
        citations: candidate.proof
          ? [candidate.row.webCitation, candidate.proof.citation]
          : [candidate.row.webCitation],
      },
    },
  ];
}

export interface LadderBlockInput {
  ladder: DiscoveryLadder;
  org: OrgFitProfile;
  /** Rows excluded earlier by the verifier, for the honesty line. */
  knownCount: number;
  droppedUncited: number;
  droppedStale: number;
  /** Rows the org dismissed before (grant_discovery_dismissals). Optional, additive. */
  dismissedCount?: number;
}

/**
 * Compose the ordered blocks. The grounding line comes first on purpose: a
 * recommendation the reader cannot audit the premise of is worth less than one
 * they can correct.
 */
export function composeDiscoveryLadderBlocks({
  ladder,
  org,
  knownCount,
  droppedUncited,
  droppedStale,
  dismissedCount = 0,
}: LadderBlockInput): PhilV3Block[] {
  const blocks: PhilV3Block[] = [];
  const places = org.geographies.slice(0, 2).map(formatPlaceName).filter(Boolean);
  const programs = org.programAreas.slice(0, 3);
  const populations = org.populations.slice(0, 2);
  const pickCount = (ladder.primary ? 1 : 0) + ladder.parallel.length;
  const pickNoun = pickCount === 1 ? 'opportunity fits' : 'opportunities fit';

  let openingLine: string;
  if (programs.length === 0 && populations.length === 0 && places.length === 0) {
    openingLine =
      `I checked your organization record and scanned open funders. ` +
      `Every pick below cites the funder page it was read from, sorted by fit.`;
  } else {
    const programText =
      programs.length > 0 ? `your ${programs.join(' and ')} programs` : 'your programs';
    const whereText = places.length > 0 ? ` serving ${places.join(' and ')}` : '';
    const whoText = populations.length > 0 ? ` for ${populations.join(' and ')}` : '';
    openingLine =
      `I checked ${programText} and scanned open funders${whereText}${whoText}. ` +
      (pickCount > 0
        ? `${pickCount} ${pickNoun} your 501(c)(3) status and program record, sorted by fit. `
        : '') +
      `Every pick below cites the funder page it was read from.`;
  }

  blocks.push({
    kind: 'prose',
    markdown: openingLine,
  });

  if (ladder.primary) {
    blocks.push(...pickBlock(ladder.primary, org, 'Apply to'));
  }

  if (ladder.parallel.length > 0) {
    if (ladder.allRolling) {
      blocks.push({
        kind: 'prose',
        markdown: 'Both accept asks year round, so there is no reason to sequence them.',
      });
    }
    for (const candidate of ladder.parallel) {
      blocks.push(...pickBlock(candidate, org, 'File in parallel'));
    }
  }

  if (ladder.ruledOut.length > 0) {
    blocks.push({
      kind: 'card',
      card: {
        id: 'grant-exclusions',
        kind: 'grant_exclusions',
        title: 'Ruled out',
        data: { entries: ladder.ruledOut.map((entry) => entry.sentence) },
        citations: ladder.ruledOut.map((entry) => entry.row.webCitation),
      },
    });
  }

  if (knownCount + droppedUncited + droppedStale + dismissedCount > 0) {
    const dismissed = dismissedCount > 0 ? `, ${dismissedCount} you dismissed before` : '';
    blocks.push({
      kind: 'prose',
      markdown:
        `Scan notes: ${knownCount} already tracked, ${droppedUncited} without a verifiable ` +
        `source page, ${droppedStale} already closed${dismissed}.`,
    });
  }

  return blocks;
}

/** Plain-text mirror, for the envelope's text field. Names no raw URLs. */
export function renderDiscoveryLadderText(ladder: DiscoveryLadder, org: OrgFitProfile): string {
  const lines: string[] = [];
  if (ladder.primary) {
    lines.push(`Apply to: ${ladder.primary.row.funderName}, ${ladder.primary.row.title}.`);
    lines.push(thesisFor(ladder.primary, org));
    for (const line of factLines(ladder.primary)) lines.push(line);
  }
  for (const candidate of ladder.parallel) {
    lines.push(`File in parallel: ${candidate.row.funderName}, ${candidate.row.title}.`);
  }
  if (ladder.ruledOut.length > 0) {
    lines.push('Ruled out:');
    for (const entry of ladder.ruledOut) lines.push(entry.sentence);
  }
  return lines.join('\n');
}

/** Nothing survived the eligibility rules, but exclusions are still an answer. */
export function renderAllRuledOutText(ladder: DiscoveryLadder): string {
  const count = ladder.ruledOut.length;
  const noun = count === 1 ? 'opportunity' : 'opportunities';
  return (
    `The scan verified ${count} open ${noun} and ruled every one of them out, so there is nothing ` +
    `here worth your time. Reasons:\n` +
    ladder.ruledOut.map((entry) => `- ${entry.sentence}`).join('\n')
  );
}
