/**
 * Phil flag_draft skill (Edge / Deno runtime).
 *
 * A `commits_on_approve` skill that turns "this is broken", "flag this",
 * "/flag", "report a bug", or a described failure into a STAGED Flag it card
 * (FLAG_IT_PROGRAM.md, T425, frame C): the line in the reporter's words, a
 * severity in their four words, the evidence Phil already holds from the turn,
 * and no changelog credit unless they tick it. NO model call.
 *
 *   - `run()` on a chat turn drafts from the message (or, for a bare "flag
 *     this", from their prior turn), cites the line to their own turn (`user`
 *     citation) and STAGES the payload plus the card ("Approve & flag it" /
 *     "Reject"). core.ts never calls `commit()` for this class, so nothing
 *     persists before approval. With nothing of theirs to draw from, it ASKS.
 *   - `run()` on the approval turn stages from the human-confirmed fields on
 *     `ctx.extra.flagConfirmed`; an invalid confirmation refuses.
 *   - `commit()` decodes the staged payload fail-closed and calls the port
 *     ONCE. The row's triggers write the trail and emit `report.created`; this
 *     skill sends no email and no Slack.
 *
 * Consumes the spine ONLY via `../mod.ts`. No cross-runtime import. No `any`.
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
import {
  collectTurnEvidence,
  confirmedFlagWasSupplied,
  draftActionToFlagPayload,
  extractFlagLine,
  FLAG_ASK_LINE_TEXT,
  FLAG_INVALID_CONFIRM_TEXT,
  FLAG_RECEIPT_TEXT,
  FLAG_REFUSED_TEXT,
  FLAG_SLASH,
  flagShortId,
  flagUserCitation,
  guessFlagSeverity,
  matchesFlagIntent,
  payloadToFlagDraftAction,
  readConfirmedFlag,
  renderFlagStagedText,
  type FlagDraftWritePayload,
} from './flagDraft.io.ts';
import { emitFlagDraftCards, emitFlagReceiptCards } from './flagDraft.card.ts';
import type { FlagDraftPort } from './flagDraft.port.ts';

/** The single factual claim this skill makes: "the reporter said this". */
const REPORTER_LINE_CLAIM = 'reporter_line';

/**
 * The declarative contract. Held here until the registration cell writes
 * `skills/manifests/flag_draft.md` and swaps this for the generated import.
 */
export const FLAG_DRAFT_CONTRACT: SkillContract = {
  name: 'flag_draft',
  label: 'Flag it',
  goal: 'Draft a flag from what you said, for your approval',
  version: '1.0.0',
  tier: 'light',
  workspace: 'phil',
  slash: FLAG_SLASH,
  approvalClass: 'commits_on_approve',
  inputs:
    "{ nonprofitId; the reporter's own sentence; at approval, confirmed { line, severity, evidence, creditOptIn } }",
  outputs:
    'a staged Flag it card (line, severity, evidence, credit) with Approve & flag it and Reject; on approval one bug_reports row and the receipt',
  sources: [
    {
      table: 'bug_reports',
      access: 'write',
      via: 'INSERT on approval only, as the approving person, through flagDraftPort',
    },
  ],
  factualClaims: [REPORTER_LINE_CLAIM],
  allowedCitationKinds: ['user'],
  sideEffects: [
    'INSERT public.bug_reports (nonprofit_id, reporter_id, severity, line, evidence, credit_opt_in) once, after Approve & flag it; the row trigger emits report.created and writes the Received trail line',
  ],
  abstainWhen: [
    'the message is not a flag (no failure, no flag ask, no small thing, no idea), so it falls through',
    "there is nothing of the reporter's own words to draw a line from, in which case the turn asks for one instead of staging",
    'the confirmed line is empty or over 500 characters, or the severity is outside the four words',
    "the staged organization is not the session's organization (the commit refuses and writes nothing)",
  ],
};

/** A stage-free turn: no claims, no citations, no draftAction. An ask completes; a refusal abstains. */
function plainDraft(text: string, abstain: boolean): SkillDraft {
  return {
    text,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: abstain ? { reason: text, recoverable: false } : null,
  };
}

/** A resolver that confirms ONLY this turn's own `user` citation. */
function ownTurnResolver(citation: PhilV3Citation): (candidate: PhilV3Citation) => boolean {
  return (candidate) =>
    candidate.kind === 'user' &&
    citation.kind === 'user' &&
    candidate.sessionId === citation.sessionId &&
    candidate.messageId === citation.messageId;
}

/** The flag_draft staged-write skill, parameterized by an injected port. */
export function createFlagDraftSkill(port: FlagDraftPort): Skill {
  return {
    contract: FLAG_DRAFT_CONTRACT,

    // Pure predicate: a flag, in any of its phrasings. A question about the data
    // falls through. No I/O, no provider.
    match(message: SkillMessage, _session: SkillSession): boolean {
      return matchesFlagIntent(message.text);
    },

    async run(args: SkillRunArgs): Promise<SkillDraft> {
      const nonprofitId = args.message.nonprofitId;
      const extra = args.ctx.extra;

      // (1) The approval turn: stage from what the person confirmed on the card.
      // A supplied but invalid confirmation refuses; it is not re-asked.
      const confirmed = readConfirmedFlag(extra);
      if (!confirmed && confirmedFlagWasSupplied(extra)) {
        return plainDraft(FLAG_INVALID_CONFIRM_TEXT, true);
      }

      // (2) The chat turn: draw the line from their words. Nothing to draw from
      // means ask, never invent.
      const line = confirmed?.line ?? extractFlagLine(args.message.text, args.message.history);
      if (line.length === 0) return plainDraft(FLAG_ASK_LINE_TEXT, false);

      const payload: FlagDraftWritePayload = {
        nonprofitId,
        runId: args.ctx.runId ?? '',
        severity: confirmed?.severity ?? guessFlagSeverity(args.message.text),
        line,
        evidence:
          confirmed?.evidence ??
          collectTurnEvidence({ extra, runId: args.ctx.runId, channel: args.message.channel }),
        creditOptIn: confirmed?.creditOptIn ?? false,
      };

      // (3) Provenance: the line is the reporter's own turn.
      const citation = flagUserCitation(args.session.id, args.message.sessionToken);
      const cards = await emitFlagDraftCards({
        payload,
        citation,
        idPrefix: args.ctx.runId ?? args.message.sessionToken,
        resolveCitation: ownTurnResolver(citation),
      });

      // (4) STAGE. The loop emits the draftAction and the card and writes nothing.
      return {
        text: renderFlagStagedText(payload.severity),
        reasoningSummary: null,
        citations: [citation],
        assertedClaims: [REPORTER_LINE_CLAIM],
        taskActions: [],
        draftAction: payloadToFlagDraftAction(payload),
        cards,
        abstained: null,
      };
    },

    // Governed write: ONE insert through the port, then the receipt back into the
    // card. Invoked by the approve action, never by the chat loop. A draft that
    // does not decode writes nothing and says so.
    async commit(draft: SkillDraft, session: SkillSession): Promise<SkillCommit> {
      const payload = draftActionToFlagPayload(draft.draftAction, session.nonprofitId);
      if (!payload) {
        return {
          text: FLAG_REFUSED_TEXT,
          citations: draft.citations,
          taskActions: [],
          draftAction: draft.draftAction ?? null,
          cards: [],
        };
      }

      const result = await port.insertBugReport(payload);
      const citation = draft.citations[0];
      const cards = await emitFlagReceiptCards({
        reportId: result.reportId,
        citations: draft.citations,
        idPrefix: payload.runId || session.id,
        resolveCitation: citation ? ownTurnResolver(citation) : () => false,
      });

      return {
        text: `${FLAG_RECEIPT_TEXT} Flag ${flagShortId(result.reportId)}.`,
        citations: draft.citations,
        taskActions: [],
        draftAction: {
          ...(draft.draftAction ?? {}),
          stage: 'received',
          reportId: result.reportId,
          receipt: FLAG_RECEIPT_TEXT,
        },
        cards,
      };
    },
  };
}
