/**
 * The in-turn read tool `get_activity_digest` (thread 4, "what happened this week").
 *
 * One call reads the widest window once through `ActivityDigestPort`, builds all
 * three windows (`digest/activityDigest.ts`), pushes one `card` block of kind
 * `activity_digest` into the turn's card collector, and returns the bounded
 * facts to the model as an `[aggregate:get_activity_digest]` source. It writes
 * nothing and sends nothing.
 *
 * Offered only when the org flag `phil.activity_digest` is on (read once per
 * turn by the turn runner, failing closed; see `phil/lib/deps.ts`
 * `activityDigestToolFor`). Registering it in packs, the router, labels and
 * catalogs is the wiring cell's job (T24), not this file's.
 *
 * Access: the asker's record access decides which workspaces are read at all
 * (`readableWorkspaces`), so the digest never shows a row the asker could not
 * already open. The port reads with the caller's RLS client as well.
 *
 * Model dependence: none here. The description is product text about what the
 * tool does. No `any`. No em dashes.
 */

import type { TaskActionV1 } from '../../lam/lamTaskActionTypes.ts';
import { TASK_ACTION_SCHEMA_VERSION } from '../../lam/taskActionVersion.ts';
import type { PhilV3Card } from '../envelope.ts';
import {
  ACTIVITY_DIGEST_CARD_KIND,
  ACTIVITY_DIGEST_READ,
  type ActivityDigestCardData,
  buildActivityDigest,
  type DigestAccess,
  type DigestCardRow,
  DIGEST_PERIOD_IDS,
  type DigestPeriodId,
  digestModelText,
  digestReadSince,
  digestWindows,
  readableWorkspaces,
} from '../digest/activityDigest.ts';
import type {
  ActivityDigestPort,
  DigestRaw,
  DigestWorkspace,
} from '../digest/activityDigest.port.ts';
import { NAVIGATE_USER_TARGETS } from './navigateTool.ts';
import type { SpecialistCardCollector } from './specialistToolsCards.ts';
import type { AgentReadTool, ReadToolResult } from './types.ts';

export const GET_ACTIVITY_DIGEST_TOOL_NAME = ACTIVITY_DIGEST_READ;

export interface ActivityDigestScope extends DigestAccess {
  nonprofitId: string;
  userId: string | null;
}

export interface CreateActivityDigestToolOptions {
  port: ActivityDigestPort;
  scope: ActivityDigestScope;
  cardCollector: SpecialistCardCollector;
  idPrefix?: string;
  /** Injected for tests; defaults to the wall clock. */
  now?: () => Date;
}

/** Builds the tool once assist has made the turn's card collector. */
export type ActivityDigestToolFactory = (cardCollector: SpecialistCardCollector) => AgentReadTool;

/** Where a row's "open" step goes: the workspace itself, when the catalog has it. */
const OPEN_TARGET: Readonly<Record<DigestWorkspace, string | null>> = {
  grants: 'grants',
  phil: null,
  donors: 'donors',
  financials: 'financials',
  programs: 'programs',
  events: 'events',
};

const OPEN_LABEL: Readonly<Record<DigestWorkspace, string>> = {
  grants: 'Open Grants',
  phil: 'Open Phil',
  donors: 'Open Donors',
  financials: 'Open Finances',
  programs: 'Open Programs',
  events: 'Open Events',
};

function openStep(row: DigestCardRow, stepIndex: number): TaskActionV1 | null {
  const target = OPEN_TARGET[row.workspace];
  if (!target || !NAVIGATE_USER_TARGETS.includes(target)) return null;
  const label = OPEN_LABEL[row.workspace];
  return {
    taskActionVersion: TASK_ACTION_SCHEMA_VERSION,
    stepIndex,
    intent: label,
    actionKind: 'navigate',
    target,
    args: { label },
    risk: 'read_only',
  };
}

/** Each row gets a read-only navigate step to its workspace when one exists. */
function withOpenSteps(data: ActivityDigestCardData): Record<string, unknown> {
  const periods: Record<string, unknown> = {};
  for (const id of DIGEST_PERIOD_IDS) {
    const period = data.periods[id];
    periods[id] = {
      ...period,
      rows: period.rows.map((row, index) => {
        const open = openStep(row, index);
        return open ? { ...row, open } : row;
      }),
    };
  }
  return { period: data.period, asOf: data.asOf, periods };
}

function periodArg(raw: unknown): DigestPeriodId {
  return typeof raw === 'string' && (DIGEST_PERIOD_IDS as readonly string[]).includes(raw)
    ? (raw as DigestPeriodId)
    : 'this_week';
}

async function runDigest(
  args: Record<string, unknown>,
  options: CreateActivityDigestToolOptions,
  seq: number,
): Promise<ReadToolResult> {
  const now = (options.now ?? (() => new Date()))();
  const period = periodArg(args.period);
  const { scope } = options;
  const readable = readableWorkspaces(scope);
  let raw: DigestRaw;
  try {
    raw = await options.port.load({
      nonprofitId: scope.nonprofitId,
      userId: scope.userId,
      since: digestReadSince(now),
      now,
      readable,
    });
  } catch {
    return {
      ok: false,
      payload: { cardEmitted: false, error: 'activity_digest_unavailable' },
      retrieved: [],
    };
  }
  const data = buildActivityDigest(raw, { now, userId: scope.userId, readable, period });
  const window = data.periods[period];
  const card: PhilV3Card = {
    id: `${options.idPrefix ?? 'phil'}-digest-${seq}`,
    kind: ACTIVITY_DIGEST_CARD_KIND,
    title: 'What changed',
    data: withOpenSteps(data),
    citations: [{ kind: 'aggregate', read: ACTIVITY_DIGEST_READ }],
  };
  const added = options.cardCollector.addCards([card]);
  const text = digestModelText(data);
  return {
    ok: true,
    payload: {
      cardEmitted: added > 0,
      cardId: card.id,
      period,
      window: window.label,
      rows: window.rows.map((row) => ({
        workspace: row.workspace,
        headline: row.headline,
        ...(row.detail ? { detail: row.detail } : {}),
        by: row.by,
        needsYou: row.badge.tone === 'needs_you',
      })),
      quiet: window.quiet,
      facts: text,
      note: 'The card with every window is shown to the person below your reply.',
    },
    retrieved: [
      {
        label: ACTIVITY_DIGEST_READ,
        snippet: text,
        citation: { kind: 'aggregate', read: ACTIVITY_DIGEST_READ },
      },
    ],
  };
}

function periodDescription(): string {
  const windows = digestWindows(new Date(0));
  return DIGEST_PERIOD_IDS.map((id) => `${id}: ${windows[id].label}`).join('; ');
}

export function createActivityDigestTool(options: CreateActivityDigestToolOptions): AgentReadTool {
  let sequence = 0;
  return {
    capabilityName: GET_ACTIVITY_DIGEST_TOOL_NAME,
    tool: {
      name: GET_ACTIVITY_DIGEST_TOOL_NAME,
      description:
        "Read what changed across this organization's workspaces (grants, Phil approvals, donors, " +
        'finances, programs, events) for a window: one row per workspace with what happened, who ' +
        'did it, and what is waiting on the person asking. Shows a digest card with every window. ' +
        'Reads only what this person can already see. Times are UTC.',
      inputSchema: {
        type: 'object',
        properties: {
          period: {
            type: 'string',
            enum: [...DIGEST_PERIOD_IDS],
            description: `The window to open on (${periodDescription()}).`,
          },
        },
      },
    },
    run: (args: Record<string, unknown>) => runDigest(args, options, (sequence += 1)),
  };
}

/** The factory one turn hands to assist, bound to that turn's port and asker. */
export function activityDigestToolFactory(
  options: Omit<CreateActivityDigestToolOptions, 'cardCollector'>,
): ActivityDigestToolFactory {
  return (cardCollector) => createActivityDigestTool({ ...options, cardCollector });
}
