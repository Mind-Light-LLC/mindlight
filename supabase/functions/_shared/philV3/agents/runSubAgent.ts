/**
 * Run ONE sub-agent turn: a nested aware loop built from a `SubAgentSpec`.
 *
 * The loop is `runAwareTurn`, unchanged. What makes it a sub-agent is only the
 * arguments: the spec's identity and task rules, the spec's own budget and
 * deadline, the spec's tier, and ONLY the tools the spec names, picked out of
 * the pools the parent turn already built and gated. Memory recall is off (the
 * parent already recalled and the delegation request carries the context), and
 * grounding follows the parent's per-org dial.
 *
 * NO STREAM SINK. The nested loop gets no `onTextDelta` and no `onBlockEvent`,
 * and its `onToolEvent` is a private recorder that never reaches the parent
 * stream, so the parent's frame ordering is untouched: the person sees one
 * delegate step start and end, then Phil's own answer.
 *
 * JURISDICTION. The parent's task rules carry the organization's jurisdiction
 * directive (the pack clauses in force, and for a non-US organization the
 * filing instrument, currency and identity vocabulary). A sub-agent's own task
 * rules replace the parent's, so the runner appends the SAME directive, built
 * from the same baseline fields the parent prompt reads, to every agent's
 * rules. Without it Phil Compliance could answer a Canadian charity with Form
 * 990 guidance while the parent turn knew better.
 *
 * CITATIONS. The parent's cite-or-strip admits a delegated sentence only when it
 * carries a `[kind:<id>]` marker that resolves against the sources the delegate
 * tool hands up. That syntax lived only in the parent's prompt, so until
 * 2026-09-23 every sub-agent answered without markers and the parent abstained
 * over a correct, record-backed answer (live: "what grants do we have open").
 * The runner now appends the parent's marker syntax and admission rules to
 * every agent's rules, after the spec's own, so no spec can forget them.
 *
 * TOOL EVIDENCE. A spec declaring `requiresToolEvidence` gets an honest abstain
 * whenever its finished loop read nothing (see toolEvidence.ts).
 *
 * Never throws. A nested loop that throws becomes a `stop: 'error'` run with an
 * honest one-line text, so a failed delegation is a tool error the parent model
 * reads and relays, never a dead turn. No `any`, no em dashes.
 */

import { ANSWER_ADMISSION_RULES, CITATION_MARKER_RULES } from '../agent/answerAdmission.ts';
import { buildFiduciarySecurityCharter } from '../agent/awareSystem.ts';
import { createRetrievalBudget } from '../agent/budget.ts';
import { runAwareTurn } from '../agent/loop.ts';
import { runSafetyLeadReferee } from '../../phil/safetyLeadReferee.ts';
import type {
  AgentActionTool,
  AgentReadTool,
  AwareToolEvent,
  AwareTurnArgs,
} from '../agent/types.ts';
import { withJurisdictionDirective } from '../jurisdictionDirective.ts';
import { modelForTier } from '../providers/routing.ts';
import type { PerceiveSnapshot } from '../skills/assist.io.ts';
import { enforceToolEvidence, readToolNames } from './toolEvidence.ts';
import type { SubAgentParentContext, SubAgentRun, SubAgentSpec } from './types.ts';

/**
 * Upper bound on one sub-agent's wall clock, whatever its spec asks for. A
 * RATION sized to what one nested loop costs against the parent's 45 s turn
 * today; registered in scripts/audit/shim_registry.json. It stays under the
 * loop's 45 s total deadline extension so the parent always keeps a round to
 * read the result.
 */
export const SUBAGENT_DEADLINE_CAP_MS = 40_000;

/** Floor, so a malformed spec cannot hand the nested loop a deadline already past. */
const SUBAGENT_DEADLINE_FLOOR_MS = 5_000;

/** Honest text for a nested loop that threw. */
export const SUBAGENT_FAILED_TEXT = 'This agent could not finish the task.';

/** The spec's deadline, clamped into [floor, cap]. Also the delegate tool's `slowMs`. */
export function subAgentDeadlineMs(spec: SubAgentSpec): number {
  const asked = Number.isFinite(spec.deadlineMs) ? spec.deadlineMs : SUBAGENT_DEADLINE_CAP_MS;
  return Math.min(SUBAGENT_DEADLINE_CAP_MS, Math.max(SUBAGENT_DEADLINE_FLOOR_MS, asked));
}

/** The read-tool capability names a spec admits, specialist prefixes applied. */
export function admittedReadNames(spec: SubAgentSpec): Set<string> {
  return new Set([
    ...spec.readCapabilities,
    ...spec.specialistSkills.map((skill) => `specialist.${skill}`),
    ...spec.stagedSkills.map((skill) => `specialist.staged.${skill}`),
  ]);
}

/** Only the parent's read tools the spec names. Never adds a tool the parent lacks. */
export function selectReadTools(
  spec: SubAgentSpec,
  pool: readonly AgentReadTool[],
): AgentReadTool[] {
  const admitted = admittedReadNames(spec);
  return pool.filter((tool) => admitted.has(tool.capabilityName));
}

/** Only the parent's (autonomy-filtered) action tools the spec names. */
export function selectActionTools(
  spec: SubAgentSpec,
  pool: readonly AgentActionTool[],
): AgentActionTool[] {
  const admitted = new Set(spec.actionCapabilities);
  return pool.filter((tool) => admitted.has(tool.capabilityName));
}

/**
 * The spec's task rules, then the parent's citation-marker syntax and answer
 * admission rules (see CITATIONS above), then the parent's jurisdiction
 * directive, read from the same baseline fields `buildAwareSystem` reads. The
 * directive is omitted when no organization resolves, exactly as the parent
 * prompt omits it.
 */
export function subAgentTaskRules(spec: SubAgentSpec, baseline: PerceiveSnapshot): string {
  const org = baseline?.snapshot?.organization;
  const rules = [
    spec.taskRules,
    CITATION_MARKER_RULES,
    ANSWER_ADMISSION_RULES,
    buildFiduciarySecurityCharter(),
  ].join('\n');
  return withJurisdictionDirective(rules, {
    countryCode: org?.jurisdictionCode,
    subdivisionCode: org?.subdivisionCode,
    identifier: org?.ein,
    organizationName: org?.name?.trim(),
  });
}

/** Build the nested loop's arguments. Pure; exported so the tests can pin it. */
export function buildSubAgentTurnArgs(
  spec: SubAgentSpec,
  parent: SubAgentParentContext,
  request: string,
  onToolEvent: (event: AwareToolEvent) => void,
): AwareTurnArgs {
  const now = parent.now ?? Date.now;
  return {
    provider: parent.provider,
    identity: spec.identity,
    taskRules: subAgentTaskRules(spec, parent.baseline),
    baseline: parent.baseline,
    readTools: selectReadTools(spec, parent.readTools),
    actionTools: selectActionTools(spec, parent.actionTools),
    readContext: parent.readContext,
    message: request,
    budget: createRetrievalBudget(spec.budget.reads, spec.budget.actions),
    wallClockDeadlineMs: now() + subAgentDeadlineMs(spec),
    orgClock: parent.orgClock ?? null,
    model: modelForTier(spec.tier, parent.env),
    memory: null,
    nonprofitId: parent.nonprofitId,
    groundingEnabled: parent.groundingEnabled,
    pageContext: parent.pageContext ?? null,
    ...(parent.endUserId ? { endUserId: parent.endUserId } : {}),
    onToolEvent,
  };
}

/** Run the sub-agent. Never throws; a throw is an honest `error` run. */
export async function runSubAgentTurn(
  spec: SubAgentSpec,
  parent: SubAgentParentContext,
  request: string,
): Promise<SubAgentRun> {
  const toolsCalled: string[] = [];
  const recordTool = (event: AwareToolEvent): void => {
    if (event.phase === 'start') toolsCalled.push(event.toolName);
  };
  const base = { agent: spec.id, label: spec.label, toolsCalled };
  try {
    const run = parent.runTurn ?? runAwareTurn;
    const args = buildSubAgentTurnArgs(spec, parent, request, recordTool);
    const result = await run(args);
    return runSafetyLeadReferee(
      spec,
      enforceToolEvidence(
        spec,
        {
          ...base,
          text: result.text,
          stop: result.stop,
          recordsConsulted: result.recordsConsulted ?? [],
          stagedActions: result.stagedActions,
          retrieved: result.retrieved,
          usage: result.usage ?? null,
          modelId: result.modelId,
        },
        readToolNames(args.readTools),
      ),
    );
  } catch {
    return {
      ...base,
      text: SUBAGENT_FAILED_TEXT,
      stop: 'error',
      recordsConsulted: [],
      stagedActions: [],
      retrieved: [],
      usage: null,
      modelId: null,
    };
  }
}
