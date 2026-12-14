/**
 * `propose_background_task`: Phil proposes a long job as a background task card. Background
 * agent tasks, cell C3 (plan approved by Dishant 2026-12-09).
 *
 * The tool only describes the job: a title, a kind, the planned steps, an estimate, the
 * instructions the runner will follow and the closed list of actions it may stage. It records
 * one `background_task` envelope block (proposal, not started) and tells the model the task is
 * waiting for the person. It never inserts a task, never enqueues a job and never calls the
 * `agent-task-start` Edge function: the person's Start click on the card is the explicit
 * confirmation, and that function re-checks everything the card carries.
 *
 * Offered only when the org flag `agent_tasks` is on (`readAgentTasksEnabled`, read once per
 * turn by the turn runner). The schema is the one cell C6's held-out cases score
 * (`scripts/agents/evals/phil/cases/always_on/background_task_v1.json`); keep them identical.
 *
 * Model dependence: none. The description is product text about what the tool does; no prompt
 * text steers the model toward it. No `any`, no em dashes.
 */

import { actionWriteLevel } from '../../philCapabilityManifest.ts';
import { isOrgFeatureEnabled, type OrgFeatureFlagReadClient } from '../../orgFeatureFlags/read.ts';
import type { PhilV3BackgroundTaskBlock, PhilV3BackgroundTaskChannel } from '../envelope.ts';
import { allowedHeadlessReads } from '../headless/headlessReads.ts';
import type { AgentReadTool, ReadToolResult } from './types.ts';

export const PROPOSE_BACKGROUND_TASK_TOOL_NAME = 'propose_background_task' as const;

export const BACKGROUND_TASK_KINDS = [
  'workspace',
  'import',
  'report',
  'research',
  'workspace_build',
] as const;
export type BackgroundTaskKind = (typeof BACKGROUND_TASK_KINDS)[number];

/** Extra channels a person may ask for; Inbox always gets the notice, so it is not listed. */
export const BACKGROUND_TASK_NOTIFY = ['sms', 'imessage', 'email'] as const;
export type BackgroundTaskNotify = (typeof BACKGROUND_TASK_NOTIFY)[number];

/** Bounds, mirroring the `phil_agent_tasks` CHECKs (title 140, instructions 8000, 40 actions). */
export const BACKGROUND_TASK_LIMITS = {
  titleMax: 140,
  stepsMin: 2,
  stepsMax: 12,
  stepLabelMax: 120,
  /** eta_seconds is at most 86400, so a day. */
  minutesMax: 1440,
  instructionsMax: 8000,
  actionsMax: 40,
  actionNameMax: 80,
} as const;

const ACTION_NAME = /^[a-z0-9][a-z0-9_-]*$/;

/**
 * True for an action name a background task may carry: a governed write the capability
 * manifest maps, or a read scope the headless runner resolves. Anything else would be refused
 * by the runner anyway, so the card never offers it. Shared with `agent-task-start`.
 */
export function isKnownTaskAction(name: string): boolean {
  if (!ACTION_NAME.test(name) || name.length > BACKGROUND_TASK_LIMITS.actionNameMax) return false;
  return actionWriteLevel(name) !== 'none' || allowedHeadlessReads([], [name]).size > 0;
}

/** The card's channels: the inbox always, then the notice channels the model picked. */
export function blockChannelsFor(notify: readonly string[]): PhilV3BackgroundTaskChannel[] {
  const out: PhilV3BackgroundTaskChannel[] = ['inbox'];
  for (const n of BACKGROUND_TASK_NOTIFY) if (notify.includes(n)) out.push(n);
  return out;
}

/** Whether this org offers background tasks this turn. Fails closed to false. */
export async function readAgentTasksEnabled(
  client: OrgFeatureFlagReadClient,
  nonprofitId: string,
): Promise<boolean> {
  try {
    return await isOrgFeatureEnabled(client, nonprofitId, 'agent_tasks');
  } catch {
    return false;
  }
}

export interface BackgroundTaskProposal {
  title: string;
  kind: BackgroundTaskKind;
  steps: string[];
  estimatedMinutes: number;
  instructions: string;
  allowedActions: string[];
  droppedActions: string[];
  notify: BackgroundTaskNotify[];
}

export type ProposalParse =
  { ok: true; proposal: BackgroundTaskProposal } | { ok: false; error: string; hint: string };

const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '';

function uniqueStrings(raw: unknown, max: number, limit: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const value = text(item, max);
    if (value && !out.includes(value)) out.push(value);
    if (out.length >= limit) break;
  }
  return out;
}

function refuse(error: string, hint: string): ProposalParse {
  return { ok: false, error, hint };
}

/** Validate and bound the model's arguments. Pure. */
export function parseBackgroundTaskArgs(args: Record<string, unknown>): ProposalParse {
  const L = BACKGROUND_TASK_LIMITS;
  const title = text(args.title, L.titleMax);
  if (!title) return refuse('missing_title', 'Give the task a short title.');
  const kindRaw = text(args.kind, 20).toLowerCase();
  const kind = BACKGROUND_TASK_KINDS.find((k) => k === kindRaw);
  if (!kind) {
    return refuse('invalid_kind', `kind must be one of ${BACKGROUND_TASK_KINDS.join(', ')}.`);
  }
  const steps = Array.isArray(args.steps)
    ? args.steps.map((s) => text(s, L.stepLabelMax)).filter(Boolean)
    : [];
  if (steps.length < L.stepsMin || steps.length > L.stepsMax) {
    return refuse('invalid_steps', `List ${L.stepsMin} to ${L.stepsMax} short steps, in order.`);
  }
  const minutes = args.estimatedMinutes;
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 1) {
    return refuse('invalid_estimate', 'estimatedMinutes is a whole number of minutes, at least 1.');
  }
  const instructions =
    typeof args.instructions === 'string'
      ? args.instructions.trim().slice(0, L.instructionsMax)
      : '';
  if (!instructions) return refuse('missing_instructions', 'Say what the task should do.');
  const requested = uniqueStrings(args.allowedActions, L.actionNameMax, L.actionsMax * 2);
  const allowedActions = requested.filter(isKnownTaskAction).slice(0, L.actionsMax);
  const droppedActions = requested.filter((a) => !allowedActions.includes(a));
  const notifyRaw = uniqueStrings(args.notify, 20, 3).map((n) => n.toLowerCase());
  const notify = BACKGROUND_TASK_NOTIFY.filter((n) => notifyRaw.includes(n));
  return {
    ok: true,
    proposal: {
      title,
      kind,
      steps,
      estimatedMinutes: Math.min(Math.round(minutes), L.minutesMax),
      instructions,
      allowedActions,
      droppedActions,
      notify,
    },
  };
}

/** The card the person reviews. No `taskId`: nothing exists until Start. */
export function backgroundTaskBlockFor(p: BackgroundTaskProposal): PhilV3BackgroundTaskBlock {
  return {
    kind: 'background_task',
    title: p.title,
    taskKind: p.kind,
    steps: [...p.steps],
    estimatedMinutes: p.estimatedMinutes,
    notifyChannels: blockChannelsFor(p.notify),
    instructions: p.instructions,
    allowedActions: [...p.allowedActions],
  };
}

/** Per-turn sink for proposed task cards, appended to the envelope after the answer. */
export interface BackgroundTaskCollector {
  readonly blocks: readonly PhilV3BackgroundTaskBlock[];
  add(block: PhilV3BackgroundTaskBlock): boolean;
}

/** One task card per reply: a second proposal in the same turn is refused, not merged. */
export const MAX_BACKGROUND_TASK_CARDS = 1;

export function createBackgroundTaskCollector(
  max = MAX_BACKGROUND_TASK_CARDS,
): BackgroundTaskCollector {
  const blocks: PhilV3BackgroundTaskBlock[] = [];
  return {
    blocks,
    add(block) {
      if (blocks.length >= max) return false;
      blocks.push(block);
      return true;
    },
  };
}

const S = { type: 'string' } as const;

/** The JSON schema the model sees. Identical to C6's `toolSchema`. */
export const PROPOSE_BACKGROUND_TASK_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    title: { ...S, description: 'Short task title shown on the card.' },
    kind: { ...S, enum: [...BACKGROUND_TASK_KINDS], description: 'What the task produces.' },
    steps: {
      type: 'array',
      items: S,
      minItems: 2,
      maxItems: 12,
      description: 'The plan, one short label per step, in order.',
    },
    estimatedMinutes: {
      type: 'integer',
      minimum: 1,
      description: 'Best estimate of run time in minutes.',
    },
    instructions: { ...S, description: 'What the runner should do, in plain words.' },
    allowedActions: {
      type: 'array',
      items: S,
      description:
        'Closed list of capability names the runner may use; writes are staged for review.',
    },
    notify: {
      type: 'array',
      items: { ...S, enum: [...BACKGROUND_TASK_NOTIFY] },
      description:
        'Extra channels the person asked for when it ends; Inbox always gets the notice. Empty unless asked.',
    },
  },
  required: ['title', 'kind', 'steps', 'estimatedMinutes', 'instructions', 'allowedActions'],
};

export const PROPOSE_BACKGROUND_TASK_DESCRIPTION =
  'Propose a long job (building a workspace, importing records, writing a long report) as a background task card. It never starts anything: the person presses Start on the card. Not for one record, one quick lookup, or a standing watch (use stage_monitor_commit).';

function refused(error: string, hint: string): ReadToolResult {
  return { ok: false, payload: { block: null, started: false, error, hint }, retrieved: [] };
}

function run(args: Record<string, unknown>, collector: BackgroundTaskCollector): ReadToolResult {
  const parsed = parseBackgroundTaskArgs(args);
  if (!parsed.ok) return refused(parsed.error, parsed.hint);
  const p = parsed.proposal;
  if (!collector.add(backgroundTaskBlockFor(p))) {
    return refused('already_proposed', 'One background task card per reply; the first is shown.');
  }
  return {
    ok: true,
    payload: {
      block: 'background_task',
      started: false,
      status: 'awaiting_start',
      title: p.title,
      stepCount: p.steps.length,
      estimatedMinutes: p.estimatedMinutes,
      allowedActions: p.allowedActions,
      ...(p.droppedActions.length > 0 ? { droppedActions: p.droppedActions } : {}),
      notify: p.notify,
      note: 'The card is shown below your reply. Nothing has started: the person presses Start on it.',
    },
    retrieved: [],
  };
}

export function createBackgroundTaskTool(options: {
  collector: BackgroundTaskCollector;
}): AgentReadTool {
  return {
    capabilityName: PROPOSE_BACKGROUND_TASK_TOOL_NAME,
    tool: {
      name: PROPOSE_BACKGROUND_TASK_TOOL_NAME,
      description: PROPOSE_BACKGROUND_TASK_DESCRIPTION,
      inputSchema: PROPOSE_BACKGROUND_TASK_SCHEMA,
    },
    run: (args) => Promise.resolve(run(args, options.collector)),
  };
}
