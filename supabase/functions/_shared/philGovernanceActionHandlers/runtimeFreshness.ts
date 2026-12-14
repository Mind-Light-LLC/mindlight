/**
 * Consequential Phil actions must carry the runtime the operator loaded.
 * A missing or changed runtimeVersion is rejected before any write.
 *
 * Called from philGovernanceActionHandlers.ts on memory-promote, memory-correct,
 * memory-forget, work-item-approve, work-item-reject, and work-item-execute.
 * No new table. Compares body.runtimeVersion to loadAssistantRuntime.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { loadAssistantRuntime } from '../philEnterprise.ts';

export const STALE_RUNTIME_CODE = 'STALE_RUNTIME';
export const STALE_RUNTIME_MESSAGE =
  'This runtime changed since you loaded it. Refresh and try again.';
export const MISSING_RUNTIME_MESSAGE = 'runtimeVersion is required';
export const UNCONFIRMED_RUNTIME_MESSAGE = 'Unable to confirm this runtime. Refresh and try again.';

/** Actions that refuse a stale or missing runtimeVersion. */
export const FRESH_RUNTIME_ACTIONS = [
  'memory-promote',
  'memory-correct',
  'memory-forget',
  'work-item-approve',
  'work-item-reject',
  'work-item-execute',
] as const;

export class StaleRuntimeError extends Error {
  readonly code = STALE_RUNTIME_CODE;
  readonly httpStatus = 409;
  readonly submittedRuntimeVersion: string | null;
  readonly currentRuntimeVersion: string | null;

  constructor(message: string, submitted: string | null, current: string | null) {
    super(message);
    this.name = 'StaleRuntimeError';
    this.submittedRuntimeVersion = submitted;
    this.currentRuntimeVersion = current;
  }
}

export type RuntimeVersionLoader = (
  supabase: SupabaseClient,
  input: {
    nonprofitId: string;
    profileId: string;
    assistantKey?: string | null;
    taskId?: string | null;
    capabilityKey?: string | null;
    conversationId?: string | null;
  },
) => Promise<{
  data: { runtimeVersion?: string | null } | null;
  error?: unknown;
}>;

const readString = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export const submittedRuntimeVersion = (value: unknown): string | null => readString(value);

/**
 * Reloads the assistant runtime and requires the submitted version to match.
 * Returns the confirmed version. Throws StaleRuntimeError before any write.
 */
export async function requireFreshRuntimeVersion(args: {
  supabase: SupabaseClient;
  nonprofitId: string;
  profileId: string;
  assistantKey?: string | null;
  taskId?: string | null;
  capabilityKey?: string | null;
  conversationId?: string | null;
  submittedRuntimeVersion: unknown;
  loadRuntime?: RuntimeVersionLoader;
}): Promise<string> {
  const submitted = readString(args.submittedRuntimeVersion);
  if (!submitted) {
    throw new StaleRuntimeError(MISSING_RUNTIME_MESSAGE, null, null);
  }

  const load = args.loadRuntime ?? loadAssistantRuntime;
  let result: Awaited<ReturnType<RuntimeVersionLoader>>;
  try {
    result = await load(args.supabase, {
      nonprofitId: args.nonprofitId,
      profileId: args.profileId,
      assistantKey: args.assistantKey,
      taskId: args.taskId,
      capabilityKey: args.capabilityKey,
      conversationId: args.conversationId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (
      message === 'Forbidden' ||
      message.includes('do not have access') ||
      message.includes('role does not allow') ||
      message.includes('not permitted')
    ) {
      throw error;
    }
    throw new StaleRuntimeError(UNCONFIRMED_RUNTIME_MESSAGE, submitted, null);
  }

  if (result.error || !result.data?.runtimeVersion) {
    throw new StaleRuntimeError(UNCONFIRMED_RUNTIME_MESSAGE, submitted, null);
  }

  const current = result.data.runtimeVersion;
  if (current !== submitted) {
    throw new StaleRuntimeError(STALE_RUNTIME_MESSAGE, submitted, current);
  }
  return current;
}

export function staleRuntimeResponse(error: StaleRuntimeError): Response {
  return new Response(
    JSON.stringify({
      error: error.message,
      code: error.code,
      submittedRuntimeVersion: error.submittedRuntimeVersion,
      currentRuntimeVersion: error.currentRuntimeVersion,
    }),
    { status: error.httpStatus, headers: { 'Content-Type': 'application/json' } },
  );
}

/**
 * Handler seam. A Response is a 409 the router passes through. A string is the
 * version safe to store on the governance event.
 */
export async function gateFreshRuntime(args: {
  supabase: SupabaseClient;
  body: Record<string, unknown>;
  nonprofitId: string;
  profileId: string;
  assistantKey?: string | null;
  taskId?: string | null;
  conversationId?: string | null;
  capabilityKey?: string | null;
  loadRuntime?: RuntimeVersionLoader;
}): Promise<string | Response> {
  const body = args.body;
  try {
    return await requireFreshRuntimeVersion({
      supabase: args.supabase,
      nonprofitId: args.nonprofitId,
      profileId: args.profileId,
      assistantKey: readString(body.assistantKey) ?? args.assistantKey ?? null,
      taskId: readString(body.taskId) ?? args.taskId ?? null,
      capabilityKey: readString(body.capabilityKey) ?? args.capabilityKey ?? null,
      conversationId: readString(body.conversationId) ?? args.conversationId ?? null,
      submittedRuntimeVersion: body.runtimeVersion,
      loadRuntime: args.loadRuntime,
    });
  } catch (error) {
    if (error instanceof StaleRuntimeError) return staleRuntimeResponse(error);
    throw error;
  }
}
