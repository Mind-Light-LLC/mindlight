/**
 * Phil shift_fill_draft skill (Edge / Deno runtime).
 *
 * A `read_only` skill that DRAFTS the outreach message that fills an unfilled
 * volunteer opportunity, on the shared draft surface (`draftSurface.io.ts`): the
 * message at full length in a document block, a structural card with doors.
 * It composes and never sends; the send is the person's, after they edit.
 *
 * Volunteers stay coarse. The closed citation set has no volunteer kind and this
 * skill does not add one: its single factual claim (`shift_request`) is grounded
 * in the requester's own turn (`user` citation). The opportunity row is read
 * through the port only to choose and frame the shift, and the draft is a staged
 * message the person edits before it reaches anyone.
 *
 * It abstains (recoverable) when no shift is named, when none matches, when more
 * than one matches (listing them), and when the matched shift has no open spot.
 * NO model loop: the message is a deterministic template. Consumes the spine
 * ONLY via `../mod.ts`. No cross-runtime import. No `any`. No em dashes.
 */

import type {
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from '../mod.ts';
import type { PhilV3Citation } from '../citation.ts';
import { emitDraftSurface, type DraftDoor } from './draftSurface.io.ts';
import {
  buildShiftFillMessage,
  extractShiftQuery,
  isUnfilled,
  matchesShiftFillIntent,
  SHIFT_ASK_TEXT,
  SHIFT_LOOKUP_FAILED_TEXT,
  type ShiftOpportunity,
} from './shiftFillDraft.io.ts';
import { ShiftFillDraftPortError, type ShiftFillDraftPort } from './shiftFillDraft.port.ts';

/** The single factual claim this skill makes: "the requester asked to fill this shift". */
const SHIFT_REQUEST_CLAIM = 'shift_request';

/** Bound on how many candidate titles a disambiguation abstain lists. */
const CANDIDATE_LIST_MAX = 6;

/** The doors: the roster the message goes to, then back to the shift. Both are Team. */
const SHIFT_FILL_DOORS: readonly DraftDoor[] = [{ label: 'Open Team', target: 'team' }];

const CARD_TITLE = 'Shift outreach draft';
const CARD_SUMMARY =
  'A message to fill the open spots, ready to edit. Nothing is sent until you send it.';

/**
 * The declarative contract. Held here until the registration cell writes
 * `skills/manifests/shift_fill_draft.md` and swaps this for the generated import.
 */
export const SHIFT_FILL_DRAFT_CONTRACT: SkillContract = {
  name: 'shift_fill_draft',
  label: 'Fill a shift',
  goal: 'Draft the outreach message that fills an open volunteer shift',
  version: '1.0.0',
  tier: 'light',
  workspace: 'team',
  slash: 'fillshift',
  approvalClass: 'read_only',
  inputs: '{ nonprofitId, query }',
  outputs:
    'an editable outreach message for one unfilled volunteer opportunity, on the draft surface',
  sources: [{ table: 'volunteer_opportunities', access: 'read' }],
  factualClaims: [SHIFT_REQUEST_CLAIM],
  allowedCitationKinds: ['user'],
  sideEffects: [],
  abstainWhen: [
    'the message names no shift or volunteer opportunity',
    'no opportunity matches in this workspace',
    'more than one opportunity matches (asks the user to pick)',
    'the matched opportunity has no open spot',
    'the opportunity read failed',
  ],
};

function abstainDraft(reason: string, recoverable: boolean): SkillDraft {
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

/** The `user` citation for this turn, and a resolver that confirms only it. */
function turnCitation(sessionId: string, messageId: string): PhilV3Citation {
  return { kind: 'user', sessionId, messageId };
}

function ownTurnResolver(
  citation: PhilV3Citation,
): (candidate: PhilV3Citation) => Promise<boolean> {
  return (candidate) =>
    Promise.resolve(
      candidate.kind === 'user' &&
        citation.kind === 'user' &&
        candidate.sessionId === citation.sessionId &&
        candidate.messageId === citation.messageId,
    );
}

/** The shift_fill_draft read-only skill, parameterized by an injected port. */
export function createShiftFillDraftSkill(port: ShiftFillDraftPort): Skill {
  return {
    contract: SHIFT_FILL_DRAFT_CONTRACT,

    // Pure predicate: a fill-a-shift ask. No I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesShiftFillIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const query = extractShiftQuery(args.message.text);

      let found: ShiftOpportunity[];
      try {
        found = await port.findOpportunities({ nonprofitId, query });
      } catch (err) {
        if (err instanceof ShiftFillDraftPortError) {
          return abstainDraft(SHIFT_LOOKUP_FAILED_TEXT, false);
        }
        throw err;
      }

      if (found.length === 0) {
        const reason =
          query.length === 0
            ? SHIFT_ASK_TEXT
            : `I could not find a volunteer opportunity matching "${query}" in your workspace.`;
        return abstainDraft(reason, true);
      }

      // A named shift that is full is a finding, not a draft; an unnamed ask is
      // narrowed to the ones that still need people.
      const open = found.filter(isUnfilled);
      if (open.length === 0) {
        const title = found[0].title.trim();
        return abstainDraft(
          `"${title}" has no open spots on record, so there is nothing to fill.`,
          true,
        );
      }
      if (open.length > 1) {
        const titles = open
          .slice(0, CANDIDATE_LIST_MAX)
          .map((o) => o.title.trim())
          .join(', ');
        return abstainDraft(
          `More than one shift still needs people: ${titles}. Which one should I write for?`,
          true,
        );
      }

      const opp = open[0];
      const message = buildShiftFillMessage(opp, null);
      const citation = turnCitation(args.session.id, args.message.sessionToken);
      const surface = await emitDraftSurface({
        dataKind: 'shift_fill_draft',
        documentTitle: `Outreach: ${opp.title.trim()}`,
        downloadName: 'shift-outreach.md',
        cardTitle: CARD_TITLE,
        cardSummary: CARD_SUMMARY,
        body: message,
        doors: SHIFT_FILL_DOORS,
        citations: [citation],
        idPrefix: args.ctx.runId ?? args.message.sessionToken,
        resolveCitation: ownTurnResolver(citation),
      });

      return {
        text: message,
        reasoningSummary: null,
        citations: [citation],
        assertedClaims: [SHIFT_REQUEST_CLAIM],
        taskActions: [],
        draftAction: { kind: 'shift_fill_draft', opportunityId: opp.id, message },
        blocks: surface.blocks,
        cards: surface.cards,
        abstained: null,
      };
    },

    // No-op commit: `read_only` writes nothing.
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
