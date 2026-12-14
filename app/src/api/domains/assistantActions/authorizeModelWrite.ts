/**
 * Client transport for the phil `authorize_write` action (C1.1).
 *
 * Called by `assistantActions.execute` before any model-initiated write
 * handler runs. Fail-CLOSED: a network fault, a missing body, or anything
 * that is not an explicit `allowed: true` becomes a denial, so the execute
 * path drafts instead of writing. The client never sends actor or autonomy;
 * the Edge forces both.
 *
 * No `any`. No em dashes.
 */

import api from '@api/client';
import { PHIL_SUPABASE_FUNCTION } from '../intelligence/philSupabaseFunctionNames';

export interface ModelWriteDecision {
  allowed: boolean;
  writeAction: string;
  actor: 'model';
  level: string;
  autonomy: string;
  reason: string | null;
  message: string;
}

const DENIED: Omit<ModelWriteDecision, 'writeAction'> = {
  allowed: false,
  actor: 'model',
  level: 'none',
  autonomy: 'ask',
  reason: 'gate_unavailable',
  message: 'This change needs your approval before Phil can make it.',
};

function asDecision(writeAction: string, raw: unknown): ModelWriteDecision {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DENIED, writeAction };
  }
  const row = raw as Record<string, unknown>;
  if (row.allowed !== true) {
    return {
      allowed: false,
      writeAction,
      actor: 'model',
      level: typeof row.level === 'string' ? row.level : 'none',
      autonomy: typeof row.autonomy === 'string' ? row.autonomy : 'ask',
      reason: typeof row.reason === 'string' ? row.reason : 'autonomy_forbids_model_commit',
      message: typeof row.message === 'string' && row.message.trim() ? row.message : DENIED.message,
    };
  }
  return {
    allowed: true,
    writeAction,
    actor: 'model',
    level: typeof row.level === 'string' ? row.level : 'none',
    autonomy: typeof row.autonomy === 'string' ? row.autonomy : 'ask',
    reason: null,
    message: '',
  };
}

/** Ask the server whether the MODEL may commit this write. Never throws. */
export async function authorizeModelWrite(input: {
  action: string;
  nonprofitId: string;
}): Promise<ModelWriteDecision> {
  try {
    const result = await api.invoke(PHIL_SUPABASE_FUNCTION, {
      action: 'authorize_write',
      writeAction: input.action,
      nonprofitId: input.nonprofitId,
    });
    if (result.error || !result.data) {
      return { ...DENIED, writeAction: input.action };
    }
    return asDecision(input.action, result.data);
  } catch {
    return { ...DENIED, writeAction: input.action };
  }
}
