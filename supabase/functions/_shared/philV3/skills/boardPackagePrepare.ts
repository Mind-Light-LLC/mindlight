/**
 * Phil board_package_prepare skill (Edge / Deno runtime).
 *
 * The staged "prepare the board package" card (decision, Dishant, 2026-09-23:
 * Phil Board hands people the Report Studio board package, and "build the
 * card"). A `commits_on_approve` skill that STAGES and never writes:
 *
 *   - run() resolves the ONE completed month the request names (or the most
 *     recent completed month, the Studio default) and stages a
 *     `board_package_prepare` draftAction carrying only that month.
 *   - It reads no figure and makes no provider call. The package's figures come
 *     from the recorded transactions, gifts and bank balance, which the CLIENT
 *     card reads through the same workspace hooks the Studio door uses, so the
 *     month, the bank balance's as-of date and every missing input are shown on
 *     the card before approval, from the exact inputs the preparer will get.
 *   - Approval runs the Studio preparer on screen (version 1 saved as a draft
 *     revision in the Studio). Nothing is sent, published or filed.
 *
 * A month that is not complete yet, or older than the Studio offers, is refused
 * in plain words rather than moved to another month.
 *
 * The contract is held here until the registration cell writes
 * `skills/manifests/board_package_prepare.md` and swaps it for the generated
 * import (the same interim shape as flagDraft.ts). It is not in the keyword
 * router: it reaches a turn only as a staged tool (`specialist.staged.*`), which
 * the staging cell wires. No `any`, no em dashes.
 */

import type {
  Skill,
  SkillCommit,
  SkillContract,
  SkillDraft,
  SkillMessage,
  SkillRunArgs,
  SkillSession,
} from './types.ts';
import { resolveBoardPackageMonth, type BoardPackageMonth } from './boardPackagePrepare.io.ts';

export const BOARD_PACKAGE_PREPARE_CONTRACT: SkillContract = {
  name: 'board_package_prepare',
  label: 'Board package',
  goal: 'Stage the monthly board package for your approval',
  version: '1.0.0',
  tier: 'light',
  workspace: 'financials',
  slash: null,
  inputs: '{ nonprofitId; one sentence naming the month, or none for the latest completed month }',
  outputs:
    'a staged board_package_prepare card naming one completed month; the card shows the bank balance as-of date and any missing input before approval',
  sources: [],
  factualClaims: [],
  allowedCitationKinds: [],
  approvalClass: 'commits_on_approve',
  sideEffects: [
    'stages a board_package_prepare draft on draftAction; NOTHING is prepared until a human approves the card, and approval saves a draft revision in the Studio without sending or publishing it',
  ],
  abstainWhen: [
    'the named month is not complete yet',
    'the named month is older than the completed months the Studio offers',
  ],
};

/** What the card and the approval handler read. Month only; never a figure. */
export interface BoardPackageDraftAction extends Record<string, unknown> {
  kind: 'board_package_prepare';
  month: BoardPackageMonth;
  prose: string;
}

function plainDraft(text: string, abstain: boolean): SkillDraft {
  return {
    text,
    reasoningSummary: null,
    citations: [],
    assertedClaims: [],
    taskActions: [],
    draftAction: null,
    abstained: abstain ? { reason: text, recoverable: true } : null,
  };
}

function stagedProse(month: BoardPackageMonth): string {
  return (
    `Prepares the board package for ${month.label} from your recorded transactions, gifts ` +
    'and bank balance. The card shows the bank balance as-of date and anything missing ' +
    'before you approve. Approving saves a draft in the Studio; nothing is sent.'
  );
}

/** The draftAction for one month. Exported so the tests pin its shape. */
export function boardPackageDraftAction(month: BoardPackageMonth): BoardPackageDraftAction {
  return { kind: 'board_package_prepare', month, prose: stagedProse(month) };
}

function asOfDate(message: SkillMessage): Date {
  const t = Date.parse(message.receivedAt);
  return Number.isFinite(t) ? new Date(t) : new Date();
}

export function createBoardPackagePrepareSkill(): Skill {
  return {
    contract: BOARD_PACKAGE_PREPARE_CONTRACT,

    // Never keyword-routed: it is offered only as a staged tool.
    match(_message: SkillMessage, _session: SkillSession): boolean {
      return false;
    },

    run(args: SkillRunArgs): Promise<SkillDraft> {
      const resolved = resolveBoardPackageMonth(args.message.text, asOfDate(args.message));
      if (!resolved.ok) return Promise.resolve(plainDraft(resolved.reason, true));
      const action = boardPackageDraftAction(resolved.month);
      return Promise.resolve({
        text:
          `Staged the board package for ${resolved.month.label}. ` +
          'It is not prepared until you approve the card.',
        reasoningSummary: null,
        citations: [],
        assertedClaims: [],
        taskActions: [],
        draftAction: action,
        abstained: null,
      });
    },

    // Pass-through: approval runs client-side through the Studio preparer.
    commit(draft: SkillDraft, _session: SkillSession): Promise<SkillCommit> {
      return Promise.resolve({
        text: draft.text,
        citations: draft.citations,
        taskActions: draft.taskActions ?? [],
        draftAction: draft.draftAction ?? null,
        blocks: draft.blocks ?? [],
      });
    },
  };
}
