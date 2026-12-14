/**
 * Phil stewardship_draft skill (Edge / Deno runtime).
 *
 * A `read_only` skill that STAGES a short, warm, cited stewardship message for a
 * single named donor. It is the action sibling of `donor_brief`: same donor
 * resolution, same giving read, but instead of a rundown it drafts a message the
 * human can approve and send. Given a nonprofit, a best-effort name/email query,
 * and a stewardship kind (thank_you | check_in | welcome) lifted from the message,
 * it resolves candidate donors behind the port and:
 *   - abstains (recoverable) asking WHO when the query is empty/unusable,
 *   - abstains (recoverable) when zero donors resolve,
 *   - abstains (recoverable) LISTING the candidates when more than one resolves,
 *   - abstains (recoverable) when the resolved donor has no citable gift yet,
 *   - produces a short, cited draft message when exactly one donor resolves.
 *
 * Evidence is first-class: the single factual claim (`donor_giving`) is grounded in
 * the donor's most recent gift via a `donation` citation, EXACTLY like donor_brief,
 * and the dollar figure the message states IS that cited gift's amount (so the
 * stated value can never diverge from the row it cites).
 *
 * NO model loop: `run()` NEVER calls `args.provider.generate` (the message is a
 * deterministic warm template), so no model spend occurs. This skill NEVER writes:
 * it stages the draft on `draftAction` (the same bounded mirror donor_brief and the
 * commits_on_approve skills use); the actual SEND is a separate, human-approved
 * governed work item, NOT part of this skill. All I/O is behind the injected
 * `StewardshipDraftPort`; the skill body is pure mapping. Consumes the spine ONLY
 * via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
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
import type {
  DonorLedger,
  DonorLedgerGift,
  DonorMatch,
  StewardshipKind,
} from './stewardshipDraft.io.ts';
import type { StewardshipDraftPort } from './stewardshipDraft.port.ts';
import { StewardshipDraftPortError } from './stewardshipDraft.port.ts';
import { STEWARDSHIP_DRAFT_CONTRACT } from './contracts.generated.ts';
import { buildStewardshipDraftBlocks, emitStewardshipDraftCards } from './stewardshipDraft.card.ts';

/** The single factual claim this skill makes: "this donor gave this to this org". */
const DONOR_GIVING_CLAIM = 'donor_giving';

/** Bound on how many candidate names a disambiguation abstain lists. */
const CANDIDATE_LIST_MAX = 8;

/** Abstain copy. Makes no factual claim; names no domain, URL, email, or "CRM". */
const ABSTAIN_NO_QUERY = 'Which donor should I draft a message to?';
const ABSTAIN_LOOKUP_FAILED =
  'I could not draft that message right now. Please try again in a moment.';

/** The declarative contract. Pure metadata the registry, validator, and evals read. */
/**
 * Kind-specific lead phrases the routing predicate recognizes.
 *
 * The rule this list encodes: this action skill never claims the two phrasings the
 * general `thank-you-letter` recipe owns ("thank you letter" / "thank you note"). A
 * user asking for a full letter still gets the recipe.
 *
 * It was previously keyed on the single word "message", which was narrower than the
 * rule required and left every other stewardship phrasing routing to `assist`: an
 * explicit "stewardship message" was unrecognized because the word "stewardship"
 * appeared nowhere in the list, and "check in note" missed because only "check in
 * message" was listed. The stewardship-specific and check-in "note" phrasings do not
 * collide with the recipe's two contexts, so they belong here.
 */
const KIND_KEYWORDS: Readonly<Record<StewardshipKind, readonly string[]>> = {
  thank_you: [
    'thank-you message',
    'thank you message',
    // Generic stewardship phrasing: an explicit stewardship ask, in any medium the
    // recipe does not own. "thank you note" / "thank you letter" stay with the recipe.
    'stewardship message',
    'stewardship note',
    'stewardship email',
    'stewardship draft',
    // "a personal note thanking ..." is a stewardship ask, not a formal letter.
    'note thanking',
    'personal note thanking',
  ],
  check_in: ['check-in message', 'check in message', 'check-in note', 'check in note'],
  welcome: ['welcome message', 'welcome note'],
};

/** Email shape used both to extract a query subject and to gate the match. */
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;

/** A run of capitalized words (a likely proper-name subject), e.g. "Maria Lopez". */
const NAME_RUN_RE = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3})\b/;

/** The subject that directly follows the stewardship noun: "note to X", "message for X". */
const STEWARDSHIP_LEAD_IN_RE = /\b(?:note|message|email|draft)\s+(?:to|for)\s+(.+)$/i;

/**
 * A trailing purpose clause that is not part of the name: "X for their most recent
 * gift", "X about the gala". Requires a determiner after the preposition, so a name
 * such as "Friends for Literacy" is left whole.
 */
const TRAILING_PURPOSE_RE =
  /\s+(?:for|on|about|regarding|after)\s+(?:their|his|her|its|the|a|an|our|your|this|that|last|recent|latest|most)\b.*$/i;

/** Word tokens of a name query, lowercased; punctuation and one-letter initials dropped. */
function nameTokens(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-z0-9'-]+/)
    .filter((token) => token.length > 1);
}

/**
 * Resolve a donor, retrying a multi-word name by its last word. The donor read
 * matches the whole query against single name columns, so "Rowan Loopwell" never
 * matches a contact stored as first "Rowan", last "Loopwell". The retry reads by
 * the surname and keeps only candidates whose name carries EVERY word asked for,
 * so it never widens to a different person.
 */
async function resolveStewardshipDonors(
  port: StewardshipDraftPort,
  nonprofitId: string,
  query: string,
): Promise<DonorMatch[]> {
  const direct = await port.resolveDonors({ nonprofitId, query });
  if (direct.length > 0 || EMAIL_RE.test(query)) return direct;
  const tokens = nameTokens(query);
  if (tokens.length < 2) return direct;
  const bySurname = await port.resolveDonors({ nonprofitId, query: tokens[tokens.length - 1] });
  return bySurname.filter((candidate) => {
    const name = candidate.name.toLowerCase();
    return tokens.every((token) => name.includes(token));
  });
}

/**
 * Best-effort extract of the donor subject from free text. Order of preference:
 *   1. an email address anywhere in the text,
 *   2. text after a lead-in word ('to' / 'for' / 'about'),
 *   3. a capitalized name run.
 * Returns '' when nothing usable is found. Pure; never throws. Mirrors
 * donor_brief's `extractDonorQuery`, plus the stewardship phrasing lead-in ('to').
 */
export function extractStewardshipSubject(text: string): string {
  const email = text.match(EMAIL_RE);
  if (email) return email[0].trim();

  // Prefer the lead-in right after the stewardship noun ("note to X"), so an
  // earlier "to" ("I want to send a thank-you note to X") never wins.
  const leadIn = text.match(STEWARDSHIP_LEAD_IN_RE) ?? text.match(/\b(?:to|for|about)\s+(.+)$/i);
  if (leadIn) {
    const candidate = leadIn[1]
      .replace(TRAILING_PURPOSE_RE, '')
      .replace(/["'?.!]+$/g, '')
      .replace(/^["']+/g, '')
      .trim();
    if (candidate.length > 0) return candidate;
  }

  const nameRun = text.match(NAME_RUN_RE);
  if (nameRun) return nameRun[1].trim();

  return '';
}

/**
 * A donor-targeted "thank you note to/for <donor>" routes to the donor-grounded
 * `stewardship_draft` specialist, whereas generic plural-audience templates
 * ("thank-you note for our supporters", "thank you letter to our donors") and bare
 * subject-less "thank you note" phrasings stay with the `thank_you_letter` recipe.
 */
const DONOR_TARGETED_THANK_YOU_NOTE_RE = /\bthank[-\s]you note\s+(?:to|for)\b/i;
const PLURAL_GROUP_SUBJECT_RE =
  /\b(?:to|for)\s+(?:our\s+|all\s+|the\s+)?(?:supporters|donors|everyone)\b/i;

/**
 * Resolve the stewardship kind from the message text, or null when no stewardship
 * intent is present. thank_you wins over check_in over welcome on the (unusual)
 * overlap. Pure; never throws.
 */
export function resolveStewardshipKind(text: string): StewardshipKind | null {
  const lower = text.toLowerCase();
  if (KIND_KEYWORDS.thank_you.some((kw) => lower.includes(kw))) return 'thank_you';
  if (DONOR_TARGETED_THANK_YOU_NOTE_RE.test(lower) && !PLURAL_GROUP_SUBJECT_RE.test(lower)) {
    return 'thank_you';
  }
  if (KIND_KEYWORDS.check_in.some((kw) => lower.includes(kw))) return 'check_in';
  if (KIND_KEYWORDS.welcome.some((kw) => lower.includes(kw))) return 'welcome';
  return null;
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

/** The donor's first name for a warm greeting, or a gentle fallback. Pure. */
function greetingName(donor: DonorMatch): string {
  const first = donor.name.trim().split(/\s+/)[0] ?? '';
  return first.length > 0 ? first : 'there';
}

/**
 * Build the deterministic, warm stewardship message. No LLM prose: it opens with a
 * greeting, grounds itself in the donor's most recent gift (the SAME row the
 * `donation` citation points at, so the stated amount can never diverge), and
 * closes in the warm, honest tone the workspace uses. Always non-empty.
 */
export function buildStewardshipMessage(
  kind: StewardshipKind,
  donor: DonorMatch,
  gift: DonorLedgerGift,
): string {
  const name = greetingName(donor);
  const amount = formatMoney(gift.amount);
  const on = formatDate(gift.date);
  const when = on ? ` on ${on}` : '';

  if (kind === 'thank_you') {
    return (
      `Hi ${name}, thank you so much for your gift of ${amount}${when}. ` +
      'It genuinely makes our work possible, and we are grateful to have you alongside us. ' +
      'With heartfelt thanks.'
    );
  }
  if (kind === 'check_in') {
    return (
      `Hi ${name}, it has been a little while and you have been on our minds. ` +
      `Your gift of ${amount}${when} helped move our work forward, and we would love to catch ` +
      'up and share the impact it is making. Thinking of you warmly.'
    );
  }
  // welcome
  return (
    `Hi ${name}, welcome, and thank you for your first gift of ${amount}${when}. ` +
    'We are so glad you have joined us, and we cannot wait to show you the difference your ' +
    'support makes. Warmly.'
  );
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
 * Encode the staged draft onto the bounded `draftAction` mirror for the envelope.
 * REUSES the same staging mechanism donor_brief + the commits_on_approve skills
 * use (a plain `Record<string, unknown>`), introducing NO new artifact shape. It
 * carries the resolved donor, the drafted message, and the kind so a downstream
 * governed send work item has everything it needs without re-resolving.
 */
function stagedDraftAction(args: {
  kind: StewardshipKind;
  donor: DonorMatch;
  message: string;
}): Record<string, unknown> {
  return {
    kind: 'stewardship_draft',
    stewardshipKind: args.kind,
    donor: args.donor,
    message: args.message,
  };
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
 * The stewardship_draft read-only skill, parameterized by an injected port. The
 * port owns ALL I/O; this body is pure mapping and never reaches the provider.
 */
export function createStewardshipDraftSkill(port: StewardshipDraftPort): Skill {
  return {
    contract: STEWARDSHIP_DRAFT_CONTRACT,

    // Specific stewardship-draft predicate: a stewardship-message intent AND an
    // extractable donor subject. Pure, no I/O, no provider. Registered AFTER the
    // grant / mission / donor_brief skills and BEFORE the recipe wave, so a grant /
    // mission / brief phrase still routes to its own skill, the general
    // thank-you-LETTER recipe keeps "letter" / "note" phrasing (this predicate only
    // claims "message"), and a subject-less stewardship phrase falls through to assist.
    match(message: SkillMessage, _session: SkillSession): boolean {
      const text = message.text;
      if (resolveStewardshipKind(text) === null) return false;
      return extractStewardshipSubject(text).length > 0;
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const text = args.message.text;
      const kind = resolveStewardshipKind(text);
      const query = extractStewardshipSubject(text);

      // (0) No stewardship intent (defensive; match already gated this). Ask WHO.
      if (kind === null) return abstainDraft(ABSTAIN_NO_QUERY, true);

      // (1) No usable subject: ask WHO. Recoverable so assist can still take the turn.
      if (query.length === 0) return abstainDraft(ABSTAIN_NO_QUERY, true);

      // (2) Resolve candidates behind the port; a read failure abstains terminally.
      let candidates: DonorMatch[];
      try {
        candidates = await resolveStewardshipDonors(port, nonprofitId, query);
      } catch (err) {
        if (err instanceof StewardshipDraftPortError) return abstainDraft(ABSTAIN_LOOKUP_FAILED);
        throw err;
      }

      // (3) Zero matches: a data miss. Recoverable so assist may still help.
      if (candidates.length === 0) {
        return abstainDraft(`I could not find a donor named "${query}" in your workspace.`, true);
      }

      // (4) More than one match: ASK, do not guess. List the candidates. Recoverable.
      if (candidates.length > 1) {
        return abstainDraft(
          `I found more than one donor matching "${query}": ${renderCandidateList(candidates)}. Which one should I write to?`,
          true,
        );
      }

      // (5) Exactly one: load the giving ledger for the message + its citation.
      let ledger: DonorLedger;
      try {
        ledger = await port.loadDonorLedger({ nonprofitId, donor: candidates[0] });
      } catch (err) {
        if (err instanceof StewardshipDraftPortError) return abstainDraft(ABSTAIN_LOOKUP_FAILED);
        throw err;
      }

      // (6) Evidence-first: with no citable gift row, abstain (cannot ground the message).
      // Recoverable: assist may still help the user with this supporter another way.
      const gift = ledger.recentGifts[0];
      const givingCite = givingCitation(ledger);
      if (!gift || !givingCite) {
        return abstainDraft(
          `I found ${candidates[0].name.trim() || 'that supporter'}, but there are no gifts on record to ground a message on yet.`,
          true,
        );
      }

      const message = buildStewardshipMessage(kind, ledger.donor, gift);
      const citations = [givingCite];
      // The note itself, at full length, in a document surface. The card below is
      // the summary and the doors; it no longer carries the message.
      const blocks = buildStewardshipDraftBlocks({
        stewardshipKind: kind,
        message,
        citations,
      });
      const cards = await emitStewardshipDraftCards({
        stewardshipKind: kind,
        donorId: ledger.donor.id,
        message,
        citations,
        idPrefix: args.ctx.runId ?? args.message.sessionToken,
        resolveCitation: (citation) =>
          Promise.resolve(citation.kind === 'donation' && citation.donationId === gift.donationId),
      });
      return {
        text: message,
        reasoningSummary: null,
        citations,
        assertedClaims: [DONOR_GIVING_CLAIM],
        taskActions: [],
        draftAction: stagedDraftAction({ kind, donor: ledger.donor, message }),
        blocks,
        cards,
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing. Carries the validated citations +
    // staged draftAction through so the envelope surfaces the pending draft.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: [],
        draftAction: draft.draftAction ?? null,
        cards: draft.cards ?? [],
        blocks: draft.blocks,
      });
    },
  };
}
