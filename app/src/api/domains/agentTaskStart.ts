import { api } from '../client';

/**
 * The Start button of a background task card, through the `agent-task-start` Edge function
 * (cell C3, plan `background-agent-tasks`). The function checks the org's `agent_tasks` flag,
 * the caller's seat and the closed action list, inserts the `phil_agent_tasks` row with the
 * service role and enqueues the `agent_task` job. This click is the person's explicit
 * confirmation; nothing starts without it.
 *
 * This file only builds the request and turns the answer into a task id or a sentence a person
 * can act on. Every failure says that nothing was started, because that is the truth: the row is
 * inserted only on success.
 */

/** The Phil notice channel names `agent-task-start` and the task row use. */
export type AgentTaskStartChannel = 'inbox' | 'imessage' | 'sms' | 'email';

export interface AgentTaskStartRequest {
  nonprofitId: string;
  title: string;
  /** Machine kind of the task, the block's `taskKind`. */
  kind: string;
  steps: string[];
  estimatedMinutes: number;
  instructions: string;
  allowedActions: string[];
  /** Always contains `inbox`; a phone channel and email only when the person picked them. */
  notify: AgentTaskStartChannel[];
  /** Stable hash of the proposal, so a double click or a retry is one task. */
  clientKey: string;
}

export interface AgentTaskStartResult {
  taskId: string | null;
  error: string | null;
}

interface InvokeResult {
  data: unknown;
  error: { message?: string; context?: Response } | null;
}
interface FunctionsClient {
  functions: {
    invoke(name: string, options: { body: Record<string, unknown> }): Promise<InvokeResult>;
  };
}

export const AGENT_TASK_START_FUNCTION = 'agent-task-start';

const REASONS: Readonly<Record<string, string>> = {
  unauthorized: 'Sign in again and retry. Nothing was started.',
  not_a_member: 'Only people on this team can start background tasks here. Nothing was started.',
  agent_tasks_off: 'Background tasks are not turned on for this organization yet.',
  invalid_request: 'This plan is missing something Phil needs. Ask Phil to propose it again.',
  action_not_allowed:
    'This plan asks for a change background tasks may not make. Nothing was started.',
  seat_check_unavailable: 'Your team access could not be checked. Try again shortly.',
};

const FALLBACK = 'Something went wrong on our side. Nothing was started.';

function client(): FunctionsClient {
  return api.supabase as unknown as FunctionsClient;
}

function readTaskId(body: unknown): string | null {
  if (body === null || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  if (record.ok === false) return null;
  const direct = record.taskId ?? record.task_id;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  const task = record.task;
  if (task !== null && typeof task === 'object') {
    const id = (task as Record<string, unknown>).id;
    if (typeof id === 'string' && id.trim()) return id.trim();
  }
  return null;
}

async function reasonOf(error: NonNullable<InvokeResult['error']>): Promise<string> {
  try {
    const parsed: unknown = await error.context?.json();
    const code =
      parsed !== null && typeof parsed === 'object' ? (parsed as { error?: unknown }).error : null;
    return typeof code === 'string' ? (REASONS[code] ?? FALLBACK) : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

/** Start one background task from the plan the person reviewed. */
export async function startAgentTask(
  request: AgentTaskStartRequest,
): Promise<AgentTaskStartResult> {
  if (!request.nonprofitId.trim()) {
    return { taskId: null, error: 'Open a workspace first. Nothing was started.' };
  }
  const notify: AgentTaskStartChannel[] = [
    'inbox',
    ...request.notify.filter((c) => c === 'imessage' || c === 'sms' || c === 'email'),
  ];
  const body: Record<string, unknown> = {
    ...request,
    nonprofitId: request.nonprofitId.trim(),
    notify: Array.from(new Set(notify)),
  };
  try {
    const result = await client().functions.invoke(AGENT_TASK_START_FUNCTION, { body });
    if (result.error) return { taskId: null, error: await reasonOf(result.error) };
    const taskId = readTaskId(result.data);
    return taskId ? { taskId, error: null } : { taskId: null, error: FALLBACK };
  } catch {
    return { taskId: null, error: FALLBACK };
  }
}
