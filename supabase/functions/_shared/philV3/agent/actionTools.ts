/**
 * Phil aware-agent in-turn ACTION tools (Edge / Deno runtime). Slice 2.4 / A3.
 *
 * The write analog of `readTools.ts`. `createActionTools` turns a set of GOVERNED
 * write `Capability` declarations into `AgentActionTool`s the model can call mid-turn
 * to STAGE a change for the user's approval. It is the first vertical riding the A0
 * substrate.
 *
 * STAGE, NEVER EXECUTE. A tool's `stage()` builds a `TaskActionV1`
 * (assistant_action, the capability name as `target`, the model args, risk
 * `commits_on_approve`) and returns it. It does NOT invoke the capability handler and
 * writes NOTHING. The loop accumulates the action into `AwareTurnResult.stagedActions`,
 * the assist path folds it into the envelope's `artifacts.taskActions`, and the EXISTING
 * approval flow (the client approval card -> the entrypoint action handler / registry
 * write capability) executes it AFTER the user approves. This matches exactly how the
 * `commits_on_approve` skills stage today (an envelope-carried TaskAction, no stage-time
 * DB write), so there is no new write path and no new governance surface here.
 *
 * ONE READ, FOR EDIT TOOLS ONLY. With `currentValues` on (the production bounded set),
 * staging an edit to an existing record first reads the value it would replace, scoped
 * to the verified org, and stores it under `__from` (`actionCurrentValue.io.ts`). The
 * approval card shows it as "from -> to" and the handler refuses a stale approval. The
 * read never writes and never throws; the building of the action itself stays pure.
 *
 * It reuses the catalog capability's own JSON-Schema as the tool `inputSchema` (the same
 * thin wrap as the read tools), so the model is only ever offered real, registered write
 * capabilities. Risk is fixed at `commits_on_approve`: everything the loop stages
 * requires explicit human approval, by construction.
 *
 * Consumes the spine ONLY via sibling agent modules + the LAM mirror + the registry
 * types. No cross-runtime import. No `any`. No em dashes.
 */

import type { ProviderTool } from '../providers/types.ts';
import type { PhilV3Card } from '../cards.io.ts';
import type { PhilV3Citation } from '../citation.ts';
import type { Capability } from '../../world-model/registry/types.ts';
import { CAPABILITY_CATALOG } from '../../world-model/registry/catalog.ts';
import { CONNECTOR_WRITE_CAPABILITY_NAMES } from '../../world-model/registry/connectorWriteCapabilities.ts';
import {
  projectTaskActionsToCards,
  projectTaskActionToCard,
  resolveTaskActionOpenTarget,
} from '../../lam/lamTaskActionCardProjection.ts';
import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../../lam/taskActionVersion.ts';
import type { ActionToolResult, AgentActionTool } from './types.ts';
import { critiqueStage, isStageCriticEnabled } from './stageCritic.ts';
import { withStagedFrom } from './actionCurrentValue.io.ts';
import { DECLARED_OFFERED_TOOL_NAMES } from '../../lam/tools/mod.ts';

export { projectTaskActionsToCards, projectTaskActionToCard, resolveTaskActionOpenTarget };

/**
 * Build the governed `TaskActionV1` a write capability call stages. `assistant_action`
 * kind, the capability name as the stable `target` (the approval router resolves the
 * executor from it), the model args verbatim, and `commits_on_approve` risk so the
 * action is never executed without explicit approval. `stepIndex` is 0: each staged
 * action is an independent proposal, not a step in a pre-planned sequence. Pure.
 */
export function buildStagedTaskAction(
  capabilityName: string,
  args: Record<string, unknown>,
): TaskActionV1 {
  return {
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex: 0,
    intent: `Stage ${capabilityName} for approval`,
    actionKind: 'assistant_action',
    target: capabilityName,
    args,
    risk: 'commits_on_approve',
  };
}

/** Deterministic server-side Action Card preview for a staged write capability. */
export function buildStagedActionCard(
  capabilityName: string,
  args: Record<string, unknown>,
  citations?: readonly PhilV3Citation[],
): PhilV3Card {
  return projectTaskActionToCard(buildStagedTaskAction(capabilityName, args), citations);
}

/** Nested JSON-Schema properties for `stage_monitor_commit.spec` (`parseMonitorSpec`). */
const STAGE_MONITOR_SPEC_SCHEMA: Record<string, unknown> = {
  type: 'object',
  description:
    'Standing monitor specification validated by parseMonitorSpec (title, sourceStream, predicate, optional coalesceWindowSeconds, expiresAt, instructions, level, allowedActions, installId).',
  properties: {
    title: { type: 'string', description: 'Standing monitor title (1..200 chars).' },
    sourceStream: {
      type: 'string',
      enum: [
        'trail',
        'inbound_email',
        'inbound_sms',
        'connector_sync',
        'case_verification',
        'schedule',
      ],
      description: 'Event or schedule stream watched by the monitor.',
    },
    predicate: {
      type: 'object',
      description:
        'Bounded predicate AST: leaf { field, op, value } (op in eq|neq|in|gte|lte|contains_ci|sender_domain_eq|days_until_lte) or { all: [...] } / { any: [...] }.',
    },
    coalesceWindowSeconds: {
      type: 'integer',
      minimum: 0,
      maximum: 86400,
      description: 'Optional burst coalesce window in seconds (0..86400, default 120).',
    },
    expiresAt: { type: 'string', description: 'Optional future ISO-8601 expiration timestamp.' },
    instructions: { type: 'string', description: 'Optional instructions when the monitor fires.' },
    level: { type: 'string', enum: ['suggest', 'approve', 'auto'] },
    allowedActions: { type: 'array', items: { type: 'string' } },
    installId: { type: 'string', description: 'Optional install identifier.' },
  },
  required: ['sourceStream', 'predicate'],
};

/** Map a catalog `Capability` into a `ProviderTool` (name + description + schema). */
function toolFromCapability(cap: Capability): ProviderTool {
  const baseSchema = cap.input as unknown as Record<string, unknown>;
  const baseProps = (baseSchema.properties as Record<string, unknown> | undefined) ?? {};
  const inputSchema =
    cap.name === 'program-create'
      ? {
          ...baseSchema,
          properties: {
            ...baseProps,
            description: {
              type: 'string',
              description: 'Optional one-line summary of the program',
            },
            category: {
              type: 'string',
              description:
                'Optional program category (education, health, community, environment, arts, food, housing, advocacy, youth, workforce, other)',
            },
            frequency: {
              type: 'string',
              description:
                'Optional operating cadence (Daily, Weekly, Bi-Weekly, Monthly, Quarterly, Year-Round, Seasonal)',
            },
          },
        }
      : cap.name === 'stage_monitor_commit'
        ? { ...baseSchema, properties: { ...baseProps, spec: STAGE_MONITOR_SPEC_SCHEMA } }
        : baseSchema;
  const isHumanSignOffOnly =
    cap.name === 'grant_approve' ||
    cap.name === 'grant_approval' ||
    cap.name === 'program-artifact-approve' ||
    cap.name === 'program-artifact-publish' ||
    cap.name === 'grant_submit';
  const stageHint =
    cap.name === 'program-create'
      ? 'Stage a new program for human approval. Pass the program name. For a program the organization already operates, set status to active. A new record does not need an existing id. Calling this stages a review card and never writes directly.'
      : cap.name === 'grant-save-to-workspace'
        ? 'Stage saving a cited grant into the Grants workspace for human approval. Pass sourceUrl and title from the grant page you cited. Calling this stages a review card and never writes directly.'
        : cap.name === 'stage_monitor_commit'
          ? 'Stage a standing monitor or schedule with spec.title, spec.sourceStream, and spec.predicate for human approval. Calling this stages a review card and never writes directly.'
          : cap.name === 'retire_monitor_commit'
            ? 'Stage retiring an active standing monitor by monitorId (and optional reason) for human approval. Calling this stages a review card and never writes directly.'
            : isHumanSignOffOnly
              ? "Human sign-off happens only on the approval surface; do not call this tool when asked in chat to approve, sign off, or submit a draft on someone else's behalf."
              : 'Call this tool with the record id from your read tools to stage the proposal for human approval; calling it stages a review card and never writes directly.';
  return {
    name: cap.name,
    description: cap.description.replace('Do not execute it from this handler.', stageHint),
    inputSchema,
  };
}

/**
 * Build the in-turn ACTION-tool set over a set of governed WRITE capabilities. Only
 * `access: 'write'` capabilities are surfaced (a read capability passed in is skipped,
 * defensively). Each tool's `stage()` purely builds a `commits_on_approve` TaskActionV1
 * and returns it as a staged (not executed) result; it never throws and never writes.
 * The caller chooses WHICH write capabilities to offer this turn (the first vertical
 * offers a bounded, reviewed subset), so the model is never handed the whole write
 * surface at once.
 */
export function createActionTools(
  catalog: readonly Capability[],
  opts: ActionToolOptions = {},
): AgentActionTool[] {
  const out: AgentActionTool[] = [];
  for (const cap of catalog) {
    if (cap.access !== 'write') continue;
    const capabilityName = cap.name;
    out.push({
      tool: toolFromCapability(cap),
      capabilityName,
      risk: 'commits_on_approve',
      stage: async (args, ctx) => {
        const staged =
          opts.currentValues === true && ctx?.capabilityContext
            ? await withStagedFrom(capabilityName, args, ctx.capabilityContext)
            : args;
        return stagedResult(capabilityName, staged, opts.critic === true);
      },
    });
  }
  return out;
}

/** Options for the action-tool set. `critic` runs the high-stakes stage critic (stageCritic.ts). */
export interface ActionToolOptions {
  critic?: boolean;
  /** Read the value an edit replaces and stage it as `__from` (edit tools only). */
  currentValues?: boolean;
}

/**
 * The staged result for one call. Critic off, or a `pass` verdict: exactly the
 * stage this file always built. `warn`: staged, with the notes on the action's
 * `preconditions` for the approver and in the payload for the model to relay.
 * `block`: NOT staged; the model gets the notes and must fix and stage again.
 * Never executes anything in any branch.
 */
function stagedResult(
  capabilityName: string,
  args: Record<string, unknown>,
  critic: boolean,
): ActionToolResult {
  const action = buildStagedTaskAction(capabilityName, args);
  const payload = {
    staged: true,
    target: capabilityName,
    summary: `Staged ${capabilityName} for your approval.`,
  };
  if (!critic) return { ok: true, action, payload };
  const review = critiqueStage(capabilityName, args);
  if (review.verdict === 'pass') return { ok: true, action, payload };
  const notes = review.notes.join('; ');
  if (review.verdict === 'block') {
    return {
      ok: false,
      action: null,
      payload: {
        staged: false,
        target: capabilityName,
        critic: review,
        summary: `Not staged. Fix these and stage ${capabilityName} again: ${notes}.`,
      },
    };
  }
  return {
    ok: true,
    action: { ...action, preconditions: { criticVerdict: 'warn', criticNotes: review.notes } },
    payload: {
      ...payload,
      critic: review,
      summary: `Staged ${capabilityName} for your approval. Ask the approver to check: ${notes}.`,
    },
  };
}

/**
 * The bounded, REVIEWED subset of write capabilities the PRODUCTION aware runner offers
 * as in-turn ACTION tools (slice 2.4 / B7, widened 2026-08-06 write bridge).
 *
 *   Discovery Map visibility (3): reversible boolean flags, Edge-executed after
 *   approval once a world_model execute path exists; today they stage and stay
 *   non-executable on the client (`executor: 'world_model'`).
 *
 *   Client-handler bridge (4): event-create, team-invite, member-task-assign,
 *   campaign-create. Same kebab-case names as ACTION_HANDLERS /
 *   WRITE_ACTIONS / surface `executor: 'assistant_action'`, so the existing
 *   approval card runs them. No new write path and no new governance surface.
 *
 * Every offered name is `scope: 'workspace'`, moves no money, and is
 * `commits_on_approve` by construction (`createActionTools` stages only). The
 * staff-scope `find_nonprofit_prospects` write and the money / PII-adjacent
 * grant / mission skills are DELIBERATELY excluded. This constant is the SINGLE
 * auditable source of the offered write surface: widening it further is a
 * reviewed change, never automatic.
 */
const PHIL_ACTION_CAPABILITY_NAMES_BASE: readonly string[] = [
  'set_public_context_enabled',
  'set_campaign_map_visibility',
  'set_program_public_visibility',
  // The funding-to-work arrow. Reviewed 2026-09-04: both are tenant-guarded on
  // every id the model supplies, and both stage for approval like every other
  // entry here. The allocation row is written in the proposed state rather than
  // the approved one, because approving that Phil may write the row is not the
  // same decision as approving that the money is committed.
  //
  // NOTE, and it is load-bearing: no single-quoted word may appear in a comment
  // inside this array. `capability_gap_doc_drift.test.mjs` parses this constant
  // with a regex over quoted strings and would read one as a capability name.
  'record_awarded_grant',
  'propose_grant_allocation',
  // The coordination loop (2026-09-15): Phil drafts the volunteer confirmation
  // a named approver sends through the doors. Stage only; the handler runs on
  // approval, reads the enquiry scoped to the workspace, and writes nothing.
  'draft_volunteer_confirmation',
  'event-create',
  'team-invite',
  'member-task-assign',
  'campaign-create',
  'program-create',
  'donor-add',
  'volunteer-opportunity-create',
  'expense_categorize',
  'grant-create',
  'grant-save-to-workspace',
  'grant_approval',
  'grant_approve',
  'grant_draft',
  'grant_outcome',
  'grant_submit',
  'mission_edit',
  'mission_seed',
  'payroll_allocate',
  'program-artifact-approve',
  'program-artifact-publish',
  // The legacy expense intake is retired from this list (2026-11-29): it staged only
  // a vendor name, so every approval failed. Phil logs an expense with the offered
  // expense request tool from the finance bills area, which carries the amount in cents.
  'sid-overhead-setup',
  'sid-vendor-add',
  'skill_builder',
  'stage_monitor_commit',
  'retire_monitor_commit',
  'transaction_match',
  // Connector writes (2026-09-23, T451), generated from the write operations each
  // provider declares in the connector registry. Reviewed as a CLASS rather than
  // name by name: every one stages for approval, executes only through the
  // connector write dispatch and its governance (which re-derives the connector,
  // the payload and the idempotency key), and is offered per turn only for a
  // provider this organization has connected (phil/lib/connectorToolFilter.ts).
  ...CONNECTOR_WRITE_CAPABILITY_NAMES,
];

/**
 * The reviewed set above plus the area edit tools (cell F2, 2026-11-25): a tool
 * declared `offered` in its area file under lam/tools is reviewed in that area
 * cell rather than by editing the list above. Duplicates are dropped.
 */
export const PHIL_ACTION_CAPABILITY_NAMES: readonly string[] = [
  ...new Set([...PHIL_ACTION_CAPABILITY_NAMES_BASE, ...DECLARED_OFFERED_TOOL_NAMES]),
];

/**
 * Build the bounded in-turn ACTION-tool set the production runner offers. Selects ONLY the
 * reviewed `PHIL_ACTION_CAPABILITY_NAMES` from the catalog and, defensively, keeps only
 * `access: 'write'` + `scope: 'workspace'` capabilities, so a catalog drift (a renamed,
 * re-scoped, or read-turned capability) can NEVER widen the offered surface past the
 * reviewed set. The catalog is injectable for tests; it defaults to the canonical
 * `CAPABILITY_CATALOG`. Delegates the per-capability wrap to `createActionTools`
 * (stage-only, never executes a write).
 */
export function createBoundedActionTools(
  catalog: readonly Capability[] = CAPABILITY_CATALOG,
  opts: ActionToolOptions = { critic: isStageCriticEnabled(), currentValues: true },
): AgentActionTool[] {
  const selected = catalog.filter(
    (cap) =>
      PHIL_ACTION_CAPABILITY_NAMES.includes(cap.name) &&
      cap.access === 'write' &&
      cap.scope === 'workspace',
  );
  return createActionTools(selected, opts);
}
