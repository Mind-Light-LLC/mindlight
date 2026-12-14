/**
 * Phil Board: the governance sub-agent spec (Edge / Deno runtime).
 *
 * The board hand-off for the one Phil people talk to (decision, Dishant,
 * 2026-09-22, sub-agents). Board packets, meeting prep, minutes drafts, the
 * governance calendar, and what is ready before reporting to the board. Like
 * every spec it is DATA and grants nothing: the nested loop gets only the tools
 * named here that the parent turn already holds (see ../runSubAgent.ts).
 *
 * THE BOARD DOCUMENT (decision, Dishant, 2026-09-23). Board hands people the
 * Report Studio board package on Finance > Reporting, not the /board-report
 * artifact template. The package covers one completed month, is prepared from
 * the recorded transactions, gifts and bank balance, and is saved as a report
 * revision with review, letterhead and a source check. Two follow-up cells
 * connect Board to it, and until both land Board names neither:
 *   - A server-side read of the package figures (a planned world-model verb,
 *     derived from the same records and rules as the package, never generated).
 *     The package has no Edge read today; it is built client-side in
 *     src/features/financials/tabs/reporting/board-package/.
 *   - A staged "prepare the board package" card the person approves, which the
 *     client executes through the package preparer. No such staged kind exists
 *     today.
 * Meanwhile Board reads no finance figure at all: it points the person to the
 * board package on Finance > Reporting and says what the readiness read shows
 * still needs attention before the package is prepared. It does NOT read
 * `get_board_money_pack`: that verb is the Edge half of the T401 money pack,
 * which retired on 2026-09-22 behind the Studio package.
 *
 * BOUNDARIES (the reason this agent names so few tools of its own):
 *   - Phil Auditor owns the organization's books. Board names no finance
 *     specialist (finance_health, functional_expense, grant_spend,
 *     finance_coding_queue) and no ledger verb. A finance question on its own
 *     routes to Auditor. The board package figures are derived by the package
 *     from the rows; Board never computes, estimates or rounds one.
 *   - Phil Compliance owns filing status and the compliance verdicts. Board
 *     SHARES exactly one Compliance read, `get_compliance_posture`, to lay the
 *     engine's due dates, term expiries and policy obligations out as a calendar
 *     for the board, status for status. "Are we compliant" or "is the 990 filed"
 *     routes to Compliance. Board never scores and never turns `unknown` into a
 *     pass.
 *   - Shared ownership is by design (toolOwnership.ts, rule 3): the shared read
 *     leaves the parent's offer, and every naming agent keeps it. Sub-agents
 *     cannot delegate to each other, so sharing the READ is how Board uses
 *     Compliance's output without duplicating it.
 *
 * Tools, and why each is here:
 *   reads   get_reporting_readiness (what needs attention before board or funder
 *           reporting; owned here, no other agent names it),
 *           get_compliance_posture (shared with Compliance),
 *           list_active_programs (objectives and program sections) and
 *           list_open_work_items (open actions and owners); both parent-retained.
 *   staged  artifact_meeting_minutes, the meeting-minutes artifact-compose skill
 *           (skills/artifactCompose.ts). It stages an `artifact-compose` card;
 *           approval composes the document client-side. Nothing is sent or
 *           saved by this agent. It reaches the nested loop only once the parent
 *           pool carries it as a `specialist.staged.*` tool; until then the
 *           runner filters it out.
 *   actions none. Its only write path is a staged card.
 *
 * Budget, deadline and tier are a RATION (cost-sized), to be registered in
 * scripts/audit/shim_registry.json as `subagent-board-budget`. No `any`, no em
 * dashes.
 */

import type { SubAgentBudget, SubAgentSpec } from '../types.ts';
import { BOARD_DESCRIPTION, BOARD_IDENTITY, BOARD_TASK_RULES } from './prompt.ts';

/** The read verbs Phil Board may use, by capability name. */
export const BOARD_READS: readonly string[] = [
  'get_reporting_readiness',
  'get_compliance_posture',
  'list_active_programs',
  'list_open_work_items',
];

/** Reads Board shares with another agent, and which agent owns the domain. */
export const BOARD_SHARED_READS: Readonly<Record<string, 'compliance'>> = {
  get_compliance_posture: 'compliance',
};

/** The document skills Board stages, by contract name. Stage only. */
export const BOARD_STAGED_SKILLS: readonly string[] = ['artifact_meeting_minutes'];

/**
 * Six reads: readiness, the posture, programs and work items, room for the
 * planned board package read, plus one stage (a staged specialist is offered as a read tool).
 * No action capabilities.
 */
export const BOARD_BUDGET: SubAgentBudget = { reads: 6, actions: 0 };

/** Wall clock for one delegation, under the shared 40 s cap. */
export const BOARD_DEADLINE_MS = 30_000;

export const spec: SubAgentSpec = {
  id: 'board',
  label: 'Phil Board',
  toolName: 'delegate_to_board',
  description: BOARD_DESCRIPTION,
  identity: BOARD_IDENTITY,
  taskRules: BOARD_TASK_RULES,
  readCapabilities: [...BOARD_READS],
  specialistSkills: [],
  stagedSkills: [...BOARD_STAGED_SKILLS],
  actionCapabilities: [],
  tier: 'balanced',
  budget: BOARD_BUDGET,
  deadlineMs: BOARD_DEADLINE_MS,
  // A packet, a calendar or a readiness answer is about the org's own records:
  // no read, no answer.
  requiresToolEvidence: true,
};
