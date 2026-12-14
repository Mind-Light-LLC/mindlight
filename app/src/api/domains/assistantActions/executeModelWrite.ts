/**
 * Client transport for Group B/C model commits. Invokes the matching phil
 * action (`event-create`, etc.). Fail-CLOSED on transport faults: the execute
 * path drafts instead of falling through to the browser handler.
 */

import api from '@api/client';
import { PHIL_SUPABASE_FUNCTION } from '../intelligence/philSupabaseFunctionNames';
import type { ModelWriteDecision } from './authorizeModelWrite';
import type { AssistantActionPayload, AssistantActionResult } from '../assistantActionsTypes';

export const EDGE_MODEL_WRITE_ACTIONS = new Set([
  'event-create',
  'member-task-assign',
  'program-create',
  'volunteer-opportunity-create',
  'campaign-create',
]);

export interface ModelWriteCommit {
  decision: ModelWriteDecision;
  result: AssistantActionResult | null;
}

const DENIED: Omit<ModelWriteDecision, 'writeAction'> = {
  allowed: false,
  actor: 'model',
  level: 'none',
  autonomy: 'ask',
  reason: 'gate_unavailable',
  message: 'This change needs your approval before Phil can make it.',
};

function asDecision(writeAction: string, raw: Record<string, unknown>): ModelWriteDecision {
  if (raw.allowed !== true) {
    return {
      allowed: false,
      writeAction,
      actor: 'model',
      level: typeof raw.level === 'string' ? raw.level : 'none',
      autonomy: typeof raw.autonomy === 'string' ? raw.autonomy : 'ask',
      reason: typeof raw.reason === 'string' ? raw.reason : 'autonomy_forbids_model_commit',
      message: typeof raw.message === 'string' && raw.message.trim() ? raw.message : DENIED.message,
    };
  }
  return {
    allowed: true,
    writeAction,
    actor: 'model',
    level: typeof raw.level === 'string' ? raw.level : 'none',
    autonomy: typeof raw.autonomy === 'string' ? raw.autonomy : 'ask',
    reason: typeof raw.reason === 'string' ? raw.reason : null,
    message: typeof raw.message === 'string' ? raw.message : '',
  };
}

/** Authorize and, when allowed, commit on Edge. Never throws. */
export async function executeModelWrite(input: {
  action: string;
  nonprofitId: string;
  payload: AssistantActionPayload;
}): Promise<ModelWriteCommit> {
  try {
    const invoked = await api.invoke(PHIL_SUPABASE_FUNCTION, {
      action: input.action,
      nonprofitId: input.nonprofitId,
      payload: input.payload,
    });
    if (invoked.error || !invoked.data || typeof invoked.data !== 'object') {
      return { decision: { ...DENIED, writeAction: input.action }, result: null };
    }
    const row = invoked.data as Record<string, unknown>;
    const decision = asDecision(input.action, row);
    if (!decision.allowed) {
      return { decision, result: null };
    }
    const committed = row.committed === true;
    const id = typeof row.id === 'string' ? row.id : null;
    const message =
      typeof row.message === 'string' && row.message.trim()
        ? row.message
        : committed
          ? 'Done.'
          : '';
    return {
      decision,
      result: {
        success: committed,
        data: committed && id ? { id } : null,
        message,
      },
    };
  } catch {
    return { decision: { ...DENIED, writeAction: input.action }, result: null };
  }
}
