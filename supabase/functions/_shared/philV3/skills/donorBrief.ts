/**
 * Phil donor_brief skill (Edge / Deno runtime).
 *
 * A `read_only` skill that prepares a short giving brief on a single named donor.
 * Given a nonprofit and a best-effort name/email query lifted from the message, it
 * resolves candidate donors behind the port and:
 *   - abstains (recoverable) asking WHO when the query is empty/unusable,
 *   - abstains (recoverable) when zero donors resolve,
 *   - abstains (recoverable) LISTING the candidates when more than one resolves
 *     (Phil asks a structured question rather than guessing),
 *   - produces a short, cited brief when exactly one donor resolves.
 *
 * Evidence is first-class: the single factual claim (`donor_giving`) is cited to
 * the giving ledger via a `donation` citation (the donor's most recent gift row).
 *
 * NO model loop: `run()` NEVER calls `args.provider.generate` (the brief is
 * deterministic structured text), so no model spend occurs. All I/O is behind the
 * injected `DonorBriefPort`; the skill body is pure mapping. Consumes the spine
 * ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
 *
 * The word "CRM" NEVER appears in any user-facing text this skill emits.
 */

import type {
  PhilV3Citation,
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import type { DonorLedger, DonorMatch } from './donorBrief.io.ts';
import type { DonorBriefPort } from './donorBrief.port.ts';
import { DonorBriefPortError } from './donorBrief.port.ts';
import { DONOR_BRIEF_CONTRACT } from './contracts.generated.ts';

/** The single factual claim this skill makes: "this donor gave this to this org". */
const DONOR_GIVING_CLAIM = 'donor_giving';

/** Bound on how many candidate names a disambiguation abstain lists. */
const CANDIDATE_LIST_MAX = 8;

/** Abstain copy. Makes no factual claim; names no domain, URL, email, or "CRM". */
const ABSTAIN_NO_QUERY = 'Which donor should I brief you on?';
const ABSTAIN_LOOKUP_FAILED =
  'I could not prepare that donor brief right now. Please try again in a moment.';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/**
 * Donor-brief phrases the routing predicate recognizes. Specific: a brief/profile
 * intent, and gated further in `match` by the presence of an extractable donor
 * subject so a bare "give me a summary" does not hijack a general turn.
 */
const BRIEF_INTENT_KEYWORDS: readonly string[] = [
  'brief',
  'tell me about',
  'who is',
  'who was',
  'donor profile',
  'prep me',
  'prep for',
  'give me a rundown',
  'rundown on',
  'summary on',
  'summary of',
  'catch me up on',
];

/**
 * Whole-word matchers for the intent phrases above. Substring matching made
 * the bare keyword "brief" fire inside the slash token `/funder_brief`, so
 * Phil's own "Research a funder" suggested card routed here and replied
 * "Which donor should I brief you on?" before recovering into assist.
 * Underscore counts as a word character, so `\bbrief\b` correctly declines
 * `funder_brief` while still matching "brief me on Maria" and "donor brief".
 */
const BRIEF_INTENT_RES: readonly RegExp[] = BRIEF_INTENT_KEYWORDS.map(
  (keyword) => new RegExp(`\\b${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'),
);

/** Email shape used both to extract a query subject and to gate the match. */
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;

/** A run of capitalized words (a likely proper-name subject), e.g. "Maria Lopez". */
/** Global, so the subject fallback can scan past a sentence-opener run. */
const NAME_RUN_SCAN_RE = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3})\b/g;

/**
 * Subjects that are clearly about the org's people/structure, not a donor.
 * "Who is on my team?" must fall through to the team-aware assist path;
 * claiming it here produced a donor-brief abstain on a roster question.
 */
const NON_DONOR_TOPIC_RE =
  /\b(?:my team|our team|the team|team members?|teammates?|staff|volunteers?|board members?|workspace|roles?)\b/;

/**
 * Lead-in captures that start with one of these are prepositional phrases or
 * questions ("on my team...", "there anyone..."), not a person. Only accept
 * them when the phrase itself names a donor-ish subject.
 */
const NON_SUBJECT_LEAD_RE =
  /^(?:on|in|at|the|a|an|my|our|your|their|this|that|there|it|what|who|whom|how|when|where|anyone|someone)\b/i;

/** Donor-ish nouns that rescue an otherwise generic captured phrase. */
const DONOR_HINT_RE = /\b(?:donors?|supporters?|givers?|funders?|patrons?)\b/i;

/**
 * Single capitalized sentence-openers the name-run regex would otherwise read
 * as a proper name ("Who", "Tell", "Brief", ...).
 */
const OPENER_STOPWORDS: ReadonlySet<string> = new Set([
  'who',
  'whom',
  'what',
  'when',
  'where',
  'why',
  'how',
  'is',
  'was',
  'are',
  'tell',
  'give',
  'show',
  'prep',
  'brief',
  'summary',
  'rundown',
  'catch',
  'draft',
  'please',
  'can',
  'could',
  'would',
  'the',
  'a',
  'an',
  'me',
]);

/**
 * Best-effort extract of the donor subject from free text. Order of preference:
 *   1. an email address anywhere in the text,
 *   2. text after a lead-in word ('about' / 'on' / 'for' / 'is'),
 *   3. a capitalized name run.
 * Returns '' when nothing usable is found. Pure; never throws.
 */
export function extractDonorQuery(text: string): string {
  const email = text.match(EMAIL_RE);
  if (email) return email[0].trim();

  const leadIn = text.match(/\b(?:about|on|for|is)\s+(.+)$/i);
  if (leadIn) {
    // Strip a trailing question mark / punctuation and surrounding quotes, and
    // cut at the first clause boundary: "on our top donor, I want the full
    // picture" is a subject plus a trailing request, not one long name. (A
    // "Last, First" phrasing loses the comma tail; the ilike still matches the
    // surname and ambiguity is handled by the candidate-list abstain.)
    const candidate = leadIn[1]
      .split(/[,;:]/)[0]
      .replace(/["'?.!]+$/g, '')
      .replace(/^["']+/g, '')
      .trim();
    // A capture that opens with a preposition/article/question word is a
    // phrase, not a person ("on my team in this workspace..."), unless it
    // names a donor-ish subject ("our biggest donor").
    if (
      candidate.length > 0 &&
      (!NON_SUBJECT_LEAD_RE.test(candidate) || DONOR_HINT_RE.test(candidate))
    ) {
      return candidate;
    }
  }

  // Scan EVERY capitalized run and take the first that is not a sentence-opener.
  // Taking only the first run meant one stopword ended the search: "Prep me for my
  // meeting with Sarah Johnson" found "Prep", rejected it as an opener, and gave up
  // before reaching the actual name, so a textbook donor-brief request fell through to
  // assist. The opener guard is unchanged; it just no longer stops the scan.
  for (const match of text.matchAll(NAME_RUN_SCAN_RE)) {
    const run = match[1].trim();
    if (!OPENER_STOPWORDS.has(run.toLowerCase())) return run;
  }

  return '';
}

/** Format a dollar amount as bounded, human text (no locale surprises). No "CRM". */
function formatMoney(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `$${Math.round(safe).toLocaleString('en-US')}`;
}

/** Format an ISO date to YYYY-MM-DD, or null when unparseable. Pure; never throws. */
function formatDate(value: string | null): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

/**
 * Build the deterministic, structured brief. No LLM prose: it states the
 * relationship span, total given, gift count, recency, and campaigns in the same
 * "story so far" tone the workspace uses. Always non-empty.
 */
export function buildBriefText(ledger: DonorLedger): string {
  const donor = ledger.donor;
  const name = donor.name.trim().length > 0 ? donor.name.trim() : 'This supporter';
  const first = formatDate(donor.firstGift);
  const last = formatDate(donor.lastGift);

  const sentences: string[] = [];

  // Relationship span + lifetime giving.
  if (first && last && first !== last) {
    sentences.push(
      `${name} has been giving since ${first}, most recently on ${last}, for ${formatMoney(donor.totalGiven)} across ${donor.giftCount} gift(s).`,
    );
  } else if (last) {
    sentences.push(
      `${name} has given ${formatMoney(donor.totalGiven)} across ${donor.giftCount} gift(s), most recently on ${last}.`,
    );
  } else {
    sentences.push(
      `${name} has given ${formatMoney(donor.totalGiven)} across ${donor.giftCount} gift(s).`,
    );
  }

  // Campaigns the giving has supported.
  if (donor.campaigns.length === 1) {
    sentences.push(`Their giving has supported ${donor.campaigns[0]}.`);
  } else if (donor.campaigns.length > 1) {
    sentences.push(`Their giving has supported ${donor.campaigns.length} campaigns.`);
  }

  // A gentle, honest closer in the workspace's tone.
  sentences.push('That is the story so far; reach out warmly and pick up where you left off.');

  return sentences.join(' ');
}

/**
 * The single `donation` citation grounding the giving claim: the donor's most
 * recent gift row. Null when the ledger surfaced no citable gift.
 */
function givingCitation(ledger: DonorLedger): PhilV3Citation | null {
  const gift = ledger.recentGifts[0];
  if (!gift) return null;
  return { kind: 'donation', donationId: gift.donationId, field: 'amount' };
}

/** A bounded, comma-joined candidate-name list for the disambiguation abstain. */
function renderCandidateList(candidates: DonorMatch[]): string {
  const names = candidates
    .slice(0, CANDIDATE_LIST_MAX)
    .map((c) => (c.name.trim().length > 0 ? c.name.trim() : (c.email ?? 'an unnamed supporter')));
  return names.join(', ');
}

/**
 * An abstain draft: zero citations, zero asserted claims; the loop emits
 * `abstained`. `recoverable` marks an abstain whose cause is data / context the
 * general `assist` aware loop might still ground (the loop then hands the turn back
 * to assist once).
 */
function abstainDraft(reason: string, recoverable = false): SkillDraft {
  return {
    text: reason,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: { reason, recoverable },
  };
}

/**
 * The donor_brief read-only skill, parameterized by an injected port. The port
 * owns ALL I/O; this body is pure mapping and never reaches the provider.
 */
export function createDonorBriefSkill(port: DonorBriefPort): Skill {
  return {
    contract: DONOR_BRIEF_CONTRACT,

    // Specific donor-brief predicate: a brief/profile intent AND an extractable
    // donor subject. Pure, no I/O, no provider. Registered AFTER the grant / mission
    // skills so a grant or mission phrase still routes to its own skill; a bare
    // brief-shaped message with no subject falls through to assist.
    match(message: SkillMessage, _session: SkillSession): boolean {
      const text = message.text;
      const lower = text.toLowerCase();
      const hasIntent = BRIEF_INTENT_RES.some((re) => re.test(lower));
      if (!hasIntent) return false;
      // Guard: team/staff/workspace questions are never donor briefs; let the
      // team-aware assist path take them.
      if (NON_DONOR_TOPIC_RE.test(lower)) return false;
      // Guard: only claim the turn when a donor subject is extractable, so generic
      // brief/summary phrasing does not hijack a grant or general question.
      return extractDonorQuery(text).length > 0;
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const query = extractDonorQuery(args.message.text);

      // (1) No usable subject: ask WHO. Recoverable so assist can still take the turn.
      if (query.length === 0) return abstainDraft(ABSTAIN_NO_QUERY, true);

      // (2) Resolve candidates behind the port; a read failure abstains RECOVERABLY.
      let candidates: DonorMatch[];
      try {
        candidates = await port.resolveDonors({ nonprofitId, query });
      } catch (err) {
        // A port failure does not preclude the aware assist loop grounding the ask
        // from OTHER reads (list_top_donors answered the same question seconds
        // before this port 400ed, measured live 2026-07-16), so hand the turn back
        // instead of dead-ending it on "try again in a moment".
        if (err instanceof DonorBriefPortError) return abstainDraft(ABSTAIN_LOOKUP_FAILED, true);
        throw err;
      }

      // (3) Zero matches: a data miss. Recoverable so assist may still help.
      if (candidates.length === 0) {
        return abstainDraft(`I could not find a donor named "${query}" in your workspace.`, true);
      }

      // (4) More than one match: ASK, do not guess. List the candidates. Recoverable.
      if (candidates.length > 1) {
        return abstainDraft(
          `I found more than one donor matching "${query}": ${renderCandidateList(candidates)}. Which one should I brief you on?`,
          true,
        );
      }

      // (5) Exactly one: load the giving ledger for the brief + its citation.
      let ledger: DonorLedger;
      try {
        ledger = await port.loadDonorLedger({ nonprofitId, donor: candidates[0] });
      } catch (err) {
        // Recoverable for the same reason as the resolve failure above.
        if (err instanceof DonorBriefPortError) return abstainDraft(ABSTAIN_LOOKUP_FAILED, true);
        throw err;
      }

      // (6) Evidence-first: with no citable gift row, abstain (cannot cite the claim).
      // Recoverable: assist may still answer a broader question about the supporter.
      const givingCite = givingCitation(ledger);
      if (!givingCite) {
        return abstainDraft(
          `I found ${candidates[0].name.trim() || 'that supporter'}, but there are no gifts on record to brief you on yet.`,
          true,
        );
      }

      return {
        text: buildBriefText(ledger),
        reasoningSummary: null,
        citations: [givingCite],
        assertedClaims: [DONOR_GIVING_CLAIM],
        taskActions: [],
        draftAction: { donor: ledger.donor },
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the validated citations through.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks,
      });
    },
  };
}
