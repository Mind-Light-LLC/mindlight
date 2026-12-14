/**
 * Phil mission_edit golden eval fixtures (Edge / Deno runtime).
 *
 * Two pure data fixtures the Deno suite consumes (no `phil:eval` runner rewire; that
 * is out of scope per the story):
 *   - `editWithRationale`: a single-field edit with a non-empty rationale + at least
 *     one source citation, where the new value does NOT contradict the recent
 *     revision, expecting the gate `editable` and (when driven through the action
 *     `commit()`) exactly one content-table UPDATE that fires the revision trigger.
 *   - `editAbstainOnContradiction`: the new value contradicts the latest revision and
 *     `override` is not set, expecting the gate `contradiction`, an abstain, and zero
 *     writes.
 *
 * Each fixture carries the inbound `message`, the `session`, the `MissionEditInput`
 * (the turn ctx.extra.edit), the loaded `MissionEditCurrent` the fake port returns,
 * the `expectedGate`, and `expectsWrite`. Pure data; no I/O, no provider, no DB, no
 * `any`. No em dashes.
 */

import type { SkillMessage, SkillSession } from './types.ts';
import type { PhilV3Citation } from '../citation.ts';
import type {
  EditGateDecision,
  MissionEditCurrent,
  MissionEditInput,
  RecentRevision,
} from './missionEdit.io.ts';

/** One pure mission_edit golden fixture. */
export interface MissionEditGoldenCase {
  name: string;
  message: SkillMessage;
  session: SkillSession;
  /** The human-confirmed single-field edit threaded into the turn ctx.extra.edit. */
  input: MissionEditInput;
  /** The loaded current value + recent revision the fake port returns for this fixture. */
  current: MissionEditCurrent;
  /** Expected pure gate decision kind. */
  expectedGate: EditGateDecision['kind'];
  /** Whether a content-table write is expected when driven through the action. */
  expectsWrite: boolean;
}

const SESSION: SkillSession = { id: 'edit-session-1', nonprofitId: 'np-golden', channel: 'web' };

function message(text: string): SkillMessage {
  return {
    userId: 'user-golden',
    nonprofitId: 'np-golden',
    channel: 'web',
    sessionToken: 'msg-golden',
    text,
    receivedAt: new Date(0).toISOString(),
  };
}

/** A `ledger` citation pointing at the mission row being revised. */
const LEDGER_CITATION: PhilV3Citation = {
  kind: 'ledger',
  table: 'nonprofit_mission',
  rowId: 'mission-row-golden',
};

const MISSION_ROW_ID = 'mission-row-golden';

// ─── Fixture 1: edit with rationale + source, no contradiction ───────────────

const RECENT_REVISION_MATCHING: RecentRevision = {
  revisionId: 'rev-golden-1',
  section: 'mission',
  // The latest revision's mission_statement matches the proposed new value, so the
  // deterministic contradiction signal stays false (this is a refinement, not a flip).
  afterState: { mission_statement: 'We help students in California learn to read.' },
  createdAt: new Date(0).toISOString(),
};

/** Edit-with-rationale golden case: rationale + source + no contradiction -> gate editable. */
export const editWithRationale: MissionEditGoldenCase = {
  name: 'editWithRationale',
  message: message('update the mission statement'),
  session: SESSION,
  input: {
    nonprofitId: 'np-golden',
    section: 'mission',
    entityId: null,
    field: 'mission_statement',
    newValue: 'We help students in California learn to read.',
    rationale: 'The board approved this wording at the spring retreat.',
    citations: [LEDGER_CITATION],
    override: false,
  },
  current: {
    exists: true,
    rowId: MISSION_ROW_ID,
    currentValue: 'We help kids read.',
    recentRevision: RECENT_REVISION_MATCHING,
  },
  expectedGate: 'editable',
  expectsWrite: true,
};

// ─── Fixture 2: abstain on contradiction without override ─────────────────────

const RECENT_REVISION_CONTRADICTORY: RecentRevision = {
  revisionId: 'rev-golden-2',
  section: 'mission',
  // The latest revision says one thing; the proposed new value flips it. Without an
  // override this is a contradiction the gate refuses.
  afterState: { mission_statement: 'We fund clean-water projects in East Africa.' },
  createdAt: new Date(0).toISOString(),
};

/** Edit-abstain-on-contradiction golden case: new value flips the recent revision, no override. */
export const editAbstainOnContradiction: MissionEditGoldenCase = {
  name: 'editAbstainOnContradiction',
  message: message('change the mission statement'),
  session: SESSION,
  input: {
    nonprofitId: 'np-golden',
    section: 'mission',
    entityId: null,
    field: 'mission_statement',
    newValue: 'We run after-school coding clubs in Texas.',
    rationale: 'A staffer suggested this on a call.',
    citations: [LEDGER_CITATION],
    override: false,
  },
  current: {
    exists: true,
    rowId: MISSION_ROW_ID,
    currentValue: 'We fund clean-water projects in East Africa.',
    recentRevision: RECENT_REVISION_CONTRADICTORY,
  },
  expectedGate: 'contradiction',
  expectsWrite: false,
};

/** Both golden cases, for a suite that iterates them. */
export const MISSION_EDIT_GOLDEN_CASES: readonly MissionEditGoldenCase[] = [
  editWithRationale,
  editAbstainOnContradiction,
];
