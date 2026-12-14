/**
 * The grant discovery LADDER: turn verified live-scan rows into a ranked
 * recommendation with explicit exclusions (Edge / Deno runtime).
 *
 * Why this exists. `grantLiveScan` already does the hard retrieval correctly: it
 * grounds a web search in the Mission Ledger, verifies every row against a
 * returned citation, drops closed deadlines, and dedupes against the tracked
 * corpus. What it then emits is a flat table of eight rows, all equally
 * weighted, and the candidates it rejects vanish into a count ("3 without a
 * verifiable source page").
 *
 * A flat table is a list, not an answer. A director reading eight rows still has
 * to decide which one to spend the next month on, and cannot see that row four
 * was invitation-only or that row six only accepts school districts as lead
 * applicant. Those are the two facts that would have saved them the month.
 *
 * So this module produces the shape that is actually useful:
 *
 *   - ONE primary recommendation, with a thesis naming the specific overlaps
 *     that make it the sharpest fit for THIS org, not a generic relevance score.
 *   - The ones worth filing in parallel, and whether sequencing matters.
 *   - "Ruled out, so you do not spend time on them", each with the concrete
 *     disqualifier. An exclusion the user cannot see is advice they cannot use.
 *
 * Honesty rules encoded here:
 *   - A fact we do not have is never inferred. Missing funder facts reduce
 *     confidence and are reported as unknown; they never manufacture a match.
 *   - A rule cannot exclude on a dimension the ORG side is silent about. With no
 *     known service area, geography never rules anything out.
 *   - Ranking is a pure function of stated overlaps, so the thesis is always
 *     traceable to the signals that produced it.
 *
 * Pure module: no Deno, no DB, no fetch. No `any`. No em dashes.
 */

import type { LedgerSnapshot } from './grantSearch.port.ts';
import type { VerifiedLiveScanRow } from './grantLiveScan.io.ts';
import { GEO_UNKNOWN_CAUTION, geographyVerdict, isNationwide } from './grantGeography.io.ts';
import { proofSignal, type FoundationProof } from './grantFoundationProof.io.ts';
import type { GrantDetailFacts } from './grantDiscoveryDetails.io.ts';

/** Hard bounds so a hostile or confused model reply cannot blow up the answer. */
const MAX_PARALLEL = 3;
const MAX_RULED_OUT = 5;
const TEXT_MAX = 320;

/**
 * Structured funder facts, all optional on purpose.
 *
 * Absence is information: it means the page did not state it, which is why every
 * consumer treats undefined as unknown rather than as false. `invitationOnly`
 * being undefined must never read as "open to applications".
 */
export interface CandidateFacts {
  amountMin: number | null;
  amountMax: number | null;
  /** Required cash match as a percentage of the award (20 means 20%). */
  matchPercent: number | null;
  /** The funder accepts no unsolicited applications. */
  invitationOnly: boolean | null;
  /** Who may be the LEAD applicant, lowercased (e.g. "nonprofit", "school district"). */
  eligibleApplicantTypes: string[];
  /** Geographies the funder will fund, as stated (e.g. "Los Angeles County"). */
  geographies: string[];
  /** Program or focus areas the funder names. */
  focusAreas: string[];
  /** How to ask, as stated (e.g. "2 page online letter of inquiry"). */
  askFormat: string | null;
  /** Stated turnaround in days from submission to decision. */
  responseDays: number | null;
  /** Applications are accepted year round. */
  rolling: boolean | null;
  /** Fine print that never affects ranking (grantDiscoveryDetails.io.ts). Absent = unknown. */
  details?: GrantDetailFacts;
}

export const EMPTY_FACTS: CandidateFacts = {
  amountMin: null,
  amountMax: null,
  matchPercent: null,
  invitationOnly: null,
  eligibleApplicantTypes: [],
  geographies: [],
  focusAreas: [],
  askFormat: null,
  responseDays: null,
  rolling: null,
};

/** The org side of the match, derived from data the skill already loads. */
export interface OrgFitProfile {
  label: string;
  /** Service area phrases, lowercased. Empty means unknown, never "anywhere". */
  geographies: string[];
  /** Program area phrases, lowercased, from mission text and pillars. */
  programAreas: string[];
  /** Who the org serves, lowercased. Empty means unknown. */
  populations: string[];
  /** True when the org record says enough to reason about fit at all. */
  grounded: boolean;
}

/** Why a candidate was excluded. Each maps to one human sentence. */
export type ExclusionReason =
  | 'invitation-only'
  | 'applicant-type-mismatch'
  | 'geography-mismatch'
  | 'match-unaffordable'
  | 'focus-mismatch';

export interface RuledOutCandidate {
  row: VerifiedLiveScanRow;
  reason: ExclusionReason;
  /** One sentence a director can act on, naming the disqualifier. */
  sentence: string;
}

/** A candidate that survived, with the overlaps that got it there. */
export interface RankedCandidate {
  row: VerifiedLiveScanRow;
  facts: CandidateFacts;
  score: number;
  /** The specific overlaps that fired, in the order they were scored. */
  signals: string[];
  /** Facts the page did not state, so the reader knows what is still unknown. */
  unknowns: string[];
  /** What the funder's own 990-PF shows, when one was found and parsed. */
  proof: FoundationProof | null;
}

export interface DiscoveryLadder {
  primary: RankedCandidate | null;
  parallel: RankedCandidate[];
  ruledOut: RuledOutCandidate[];
  /** True when both the primary and every parallel pick accept rolling asks. */
  allRolling: boolean;
}

function bound(value: string): string {
  const trimmed = value.trim();
  return trimmed.length <= TEXT_MAX ? trimmed : `${trimmed.slice(0, TEXT_MAX - 1)}…`;
}

function lowerList(values: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const value of values) {
    const normal = value.trim().toLowerCase();
    if (normal.length > 1) seen.add(normal);
  }
  return [...seen];
}

/**
 * Split prose into comparable phrases. Deliberately crude: this is a keyword
 * overlap, and pretending otherwise would oversell the match. Short filler words
 * are dropped so "and" never counts as a program overlap.
 */
const STOPWORDS: ReadonlySet<string> = new Set([
  'and',
  'the',
  'for',
  'with',
  'our',
  'their',
  'from',
  'that',
  'this',
  'are',
  'who',
  'all',
  'programs',
  'program',
  'services',
  'service',
  'support',
  'community',
  'people',
  'expand',
  'advance',
  'provide',
  'deliver',
  'build',
  'create',
  'empower',
  'serve',
  'offer',
  'help',
  'work',
  'through',
  'across',
  'within',
  'income',
]);

const UPPER_PLACE_CODES: ReadonlySet<string> = new Set([
  'ca',
  'ny',
  'tx',
  'il',
  'wa',
  'ma',
  'fl',
  'pa',
  'oh',
  'ga',
  'nc',
  'mi',
  'nj',
  'va',
  'az',
  'co',
  'dc',
  'us',
  'usa',
  'la',
  'nyc',
]);

const LOWER_PLACE_WORDS: ReadonlySet<string> = new Set(['of', 'the', 'and', 'in']);

/**
 * Restore proper capitalization for geographic names that were normalized to
 * lowercase for comparison (e.g., "long beach" -> "Long Beach",
 * "wilmington" -> "Wilmington", "los angeles county" -> "Los Angeles County").
 */
export function formatPlaceName(place: string): string {
  const trimmed = place.trim();
  if (!trimmed) return '';
  return trimmed
    .split(/\s+/)
    .map((word, idx) => {
      const lower = word.toLowerCase();
      if (UPPER_PLACE_CODES.has(lower)) return lower.toUpperCase();
      if (idx > 0 && LOWER_PLACE_WORDS.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function phrasesOf(text: string | null | undefined): string[] {
  if (typeof text !== 'string') return [];
  return lowerList(
    text
      .split(/[^a-zA-Z]+/)
      .filter((word) => word.length > 3 && !STOPWORDS.has(word.toLowerCase())),
  );
}

/**
 * Build the org side from the Mission Ledger the skill already loaded.
 *
 * No new database read and therefore no new schema surface: mission statement,
 * primary population, geographic scope, and pillar descriptions are exactly what
 * `LedgerSnapshot` already carries. `grounded` is false when there is nothing to
 * reason with, and the caller must abstain rather than rank on nothing.
 */
export function buildOrgFitProfile(ledger: LedgerSnapshot, label: string): OrgFitProfile {
  const mission = ledger.mission;
  const pillarText = ledger.pillars
    .map((pillar) => pillar.description ?? '')
    .filter((description) => description.trim().length > 0);

  const programAreas = lowerList([
    ...phrasesOf(mission?.missionStatement),
    ...pillarText.flatMap((text) => phrasesOf(text)),
  ]);
  const populations = phrasesOf(mission?.primaryPopulation);
  const geographies = lowerList(
    (mission?.geographicScope ?? '')
      .split(/[,;/]|\band\b/)
      .map((part) => part.trim())
      .filter((part) => part.length > 1),
  );

  return {
    label,
    geographies,
    programAreas,
    populations,
    grounded: programAreas.length > 0 || populations.length > 0,
  };
}

/** Case-insensitive containment either way, so "LA County" matches "county". */
function phraseMatches(a: string, b: string): boolean {
  return a.includes(b) || b.includes(a);
}

/** One overlap, keeping BOTH sides so the caller can choose what to display. */
export interface Overlap {
  /** The funder's phrase, as the page stated it (e.g. "mental health"). */
  theirs: string;
  /** The org-side token that matched (e.g. "mental"). */
  ours: string;
}

/**
 * Overlapping phrases between two lists.
 *
 * Returns pairs rather than one side, because the two are not interchangeable in
 * prose. The org side is tokenized from mission text, so it holds fragments like
 * "mental" split out of "mental health"; the funder side holds whole phrases as
 * the page wrote them. Reading the org token aloud produced the live output
 * "funds mental, which you already run". Display uses `theirs`.
 */
function intersects(left: readonly string[], right: readonly string[]): Overlap[] {
  const hits: Overlap[] = [];
  for (const l of left) {
    for (const r of right) {
      if (phraseMatches(l, r)) {
        hits.push({ theirs: l, ours: r });
        break;
      }
    }
  }
  return hits;
}

/** The funder-side phrases from a set of overlaps, deduped, for prose. */
function theirPhrases(overlaps: readonly Overlap[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const overlap of overlaps) {
    if (!seen.has(overlap.theirs)) {
      seen.add(overlap.theirs);
      out.push(overlap.theirs);
    }
  }
  return out;
}

/** Applicant types that mean "a nonprofit may lead the application". */
const NONPROFIT_LEAD_TYPES: readonly string[] = [
  'nonprofit',
  'non profit',
  'non-profit',
  '501c3',
  '501(c)(3)',
  'community based organization',
  'cbo',
  'charity',
  'charitable organization',
  'any organization',
];

/** True when the stated applicant types exclude a nonprofit lead applicant. */
export function excludesNonprofitLead(types: readonly string[]): boolean {
  if (types.length === 0) return false;
  return !types.some((type) => NONPROFIT_LEAD_TYPES.some((ok) => type.includes(ok)));
}

function exclusionSentence(
  row: VerifiedLiveScanRow,
  reason: ExclusionReason,
  facts: CandidateFacts,
): string {
  switch (reason) {
    case 'invitation-only':
      return bound(
        `${row.funderName} looks like a thematic match but accepts no unsolicited applications. ` +
          'The move there is a program officer conversation, not an application.',
      );
    case 'applicant-type-mismatch': {
      const types = facts.eligibleApplicantTypes.join(', ');
      return bound(
        `${row.title} restricts lead applicants to ${types}. Your realistic path is as a ` +
          'subcontracted partner, not as the applicant.',
      );
    }
    case 'geography-mismatch': {
      const where = facts.geographies.join(', ');
      return bound(
        `${row.title} funds ${where} only, which is a different state from where you work.`,
      );
    }
    case 'match-unaffordable':
      return bound(
        `${row.title} requires a ${facts.matchPercent}% cash match. Confirm you can document ` +
          'that before spending time on the narrative.',
      );
    case 'focus-mismatch':
      return bound(
        `${row.title} does not overlap any program you run, so a strong application would mean ` +
          'inventing a program to fit the money.',
      );
    default:
      return bound(`${row.title} was ruled out.`);
  }
}

/** Match burden above this share of the award is worth flagging as a blocker. */
export const MATCH_BURDEN_THRESHOLD = 50;

/**
 * Decide whether a candidate is disqualified, and why. Returns null when it
 * survives.
 *
 * Order matters: the hardest, most time-saving disqualifier is reported first,
 * because the sentence the director reads should be the one that actually closes
 * the question. Invitation-only beats focus, because no amount of program fit
 * gets you an application form.
 */
export function ruleOutCandidate(
  row: VerifiedLiveScanRow,
  facts: CandidateFacts,
  org: OrgFitProfile,
): RuledOutCandidate | null {
  const make = (reason: ExclusionReason): RuledOutCandidate => ({
    row,
    reason,
    sentence: exclusionSentence(row, reason, facts),
  });

  if (facts.invitationOnly === true) return make('invitation-only');
  if (excludesNonprofitLead(facts.eligibleApplicantTypes)) {
    return make('applicant-type-mismatch');
  }
  // Geography excludes ONLY on positive evidence of conflict: both sides naming a
  // state, and different states. A county that cannot be resolved to its parent
  // state returns `unknown`, which must not disqualify. Substring matching here is
  // what discarded a California funder from a Los Angeles County org, because
  // neither string contains the other. See grantGeography.io.ts.
  if (geographyVerdict(facts.geographies, org.geographies) === 'conflicts') {
    return make('geography-mismatch');
  }
  if (typeof facts.matchPercent === 'number' && facts.matchPercent > MATCH_BURDEN_THRESHOLD) {
    return make('match-unaffordable');
  }
  if (
    facts.focusAreas.length > 0 &&
    org.programAreas.length > 0 &&
    intersects(facts.focusAreas, org.programAreas).length === 0 &&
    intersects(facts.focusAreas, org.populations).length === 0
  ) {
    return make('focus-mismatch');
  }
  return null;
}

/** Weights, named so the thesis can explain itself. */
const WEIGHT_PROOF = 3;
const WEIGHT_PROGRAM = 3;
const WEIGHT_POPULATION = 2;
const WEIGHT_GEOGRAPHY = 2;
const WEIGHT_APPLICANT_TYPE = 2;
const WEIGHT_ROLLING = 1;

/**
 * Score one surviving candidate and record WHICH overlaps fired.
 *
 * The signals are the product, not the number. "Runs youth development and
 * senior programming, in the county this funder restricts itself to" is an
 * argument; "score 7" is not.
 */
export function scoreCandidate(
  row: VerifiedLiveScanRow,
  facts: CandidateFacts,
  org: OrgFitProfile,
  proof: FoundationProof | null = null,
): RankedCandidate {
  const signals: string[] = [];
  let score = 0;

  // The filing outranks the page: a page says what the funder wants to fund,
  // Part XV says what it actually paid for. One signal, weighted like a program
  // overlap, and it sits first so the thesis leads with it.
  const proofLine = proof ? proofSignal(proof) : null;
  if (proofLine) {
    score += WEIGHT_PROOF;
    signals.push(proofLine);
  }

  const programHits = intersects(facts.focusAreas, org.programAreas);
  if (programHits.length > 0) {
    score += WEIGHT_PROGRAM * Math.min(programHits.length, 2);
    // The funder's own phrase, never the org token that matched it. The org side is
    // tokenized mission text holding fragments like "mental" split out of "mental
    // health", which is where the live output "funds mental" came from.
    signals.push(
      `funds ${theirPhrases(programHits).slice(0, 2).join(' and ')}, which you already run`,
    );
  }

  const populationHits = intersects(facts.focusAreas, org.populations);
  if (populationHits.length > 0) {
    score += WEIGHT_POPULATION;
    signals.push(
      `targets ${theirPhrases(populationHits).slice(0, 2).join(' and ')}, the population you serve`,
    );
  }

  const geoVerdict = geographyVerdict(facts.geographies, org.geographies);
  if (geoVerdict === 'includes') {
    // A funder narrowed to one place that happens to include you is a stronger
    // signal than a nationwide one, because the applicant pool is smaller.
    const narrow = !isNationwide(facts.geographies) && facts.geographies.length <= 2;
    score += WEIGHT_GEOGRAPHY + (narrow ? 1 : 0);
    signals.push(
      narrow
        ? `restricts itself to ${facts.geographies.slice(0, 2).join(' and ')}, where you operate`
        : 'funds organizations nationwide, so your location is not a barrier',
    );
  }

  if (
    facts.eligibleApplicantTypes.length > 0 &&
    !excludesNonprofitLead(facts.eligibleApplicantTypes)
  ) {
    score += WEIGHT_APPLICANT_TYPE;
    signals.push('accepts a nonprofit as the lead applicant');
  }

  if (facts.rolling === true) {
    score += WEIGHT_ROLLING;
    signals.push('accepts asks year round, so it does not compete with a fixed deadline');
  }

  const unknowns: string[] = [];
  if (facts.amountMax === null && facts.amountMin === null) unknowns.push('award size');
  if (facts.askFormat === null) unknowns.push('what to submit');
  if (facts.responseDays === null) unknowns.push('response time');
  if (facts.invitationOnly === null) unknowns.push('whether it takes unsolicited asks');
  if (geoVerdict === 'unknown' && facts.geographies.length > 0) {
    unknowns.push(GEO_UNKNOWN_CAUTION);
  }

  return { row, facts, score, signals, unknowns, proof };
}

export interface BuildLadderInput {
  verified: readonly VerifiedLiveScanRow[];
  /** Facts by URL key. A row with no entry is scored on an empty fact set. */
  factsByUrlKey: ReadonlyMap<string, CandidateFacts>;
  org: OrgFitProfile;
  /** 990-PF proof by URL key. A row with no entry ranks on the page alone. */
  proofsByUrlKey?: ReadonlyMap<string, FoundationProof>;
}

/**
 * Rank the verified rows into the ladder.
 *
 * Ties break on the row order the retrieval returned, which is the model's own
 * relevance ordering, so the result is deterministic for a given input. A
 * candidate with zero signals can still be primary when nothing scored: the
 * honest read is then "this is the only thing we found", and the composer says
 * so rather than inventing a rationale.
 */
export function buildDiscoveryLadder({
  verified,
  factsByUrlKey,
  org,
  proofsByUrlKey,
}: BuildLadderInput): DiscoveryLadder {
  const survivors: RankedCandidate[] = [];
  const ruledOut: RuledOutCandidate[] = [];

  for (const row of verified) {
    const facts = factsByUrlKey.get(row.urlKey) ?? EMPTY_FACTS;
    const excluded = ruleOutCandidate(row, facts, org);
    if (excluded) {
      if (ruledOut.length < MAX_RULED_OUT) ruledOut.push(excluded);
      continue;
    }
    survivors.push(scoreCandidate(row, facts, org, proofsByUrlKey?.get(row.urlKey) ?? null));
  }

  survivors.sort((a, b) => b.score - a.score);
  const primary = survivors[0] ?? null;
  const parallel = survivors.slice(1, 1 + MAX_PARALLEL);
  const picked = primary ? [primary, ...parallel] : parallel;
  const allRolling = picked.length > 1 && picked.every((c) => c.facts.rolling === true);

  return { primary, parallel, ruledOut, allRolling };
}
