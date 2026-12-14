import type {
  CancelPhilJobInput,
  CancelPhilJobReceipt,
  PhilGuardrailsState,
  UpdatePhilGuardrailsInput,
} from './intelligenceApiTypes';
import { invokePhilAction } from './philInvoke';

export type AgentAccessState = {
  enabled: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
};

const INCOMPLETE = 'Setting incomplete.';
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

async function settle<T>(
  req: Promise<{ data: unknown; error: unknown }>,
  parse: (v: unknown) => T | null,
): Promise<{ data: T | null; error: Error | null }> {
  const { data, error } = await req;
  if (error) return { data: null, error: error instanceof Error ? error : new Error(INCOMPLETE) };
  const value = parse(data);
  return value ? { data: value, error: null } : { data: null, error: new Error(INCOMPLETE) };
}

const parseAccess = (v: unknown): AgentAccessState | null =>
  isObj(v) && isBool(v.enabled)
    ? { enabled: v.enabled, updatedAt: str(v.updatedAt), updatedBy: str(v.updatedBy) }
    : null;

const parseGuardrails = (v: unknown): PhilGuardrailsState | null =>
  isObj(v) &&
  isBool(v.paused) &&
  isBool(v.autoEnabled) &&
  typeof v.autoMaxAmountCents === 'number' &&
  Number.isFinite(v.autoMaxAmountCents) &&
  isBool(v.allowExternalSendAuto)
    ? {
        paused: v.paused,
        pauseReason: str(v.pauseReason),
        pausedBy: str(v.pausedBy),
        pausedAt: str(v.pausedAt),
        autoEnabled: v.autoEnabled,
        autoMaxAmountCents: Math.max(0, Math.floor(v.autoMaxAmountCents)),
        allowExternalSendAuto: v.allowExternalSendAuto,
        updatedAt: str(v.updatedAt),
      }
    : null;

const parseCancel = (v: unknown): CancelPhilJobReceipt | null =>
  isObj(v) && v.ok === true && (v.status === 'cancelled' || v.status === 'stopped')
    ? {
        ok: true,
        jobId: str(v.jobId),
        actorId: str(v.actorId),
        status: v.status,
        updatedAt: str(v.updatedAt),
      }
    : null;

export function intelligenceApiAgentAccessMethods() {
  return {
    getAgentAccess: (nonprofitId: string) =>
      settle(invokePhilAction('agent-access-get', { nonprofitId }), parseAccess),
    setAgentAccess: (p: { nonprofitId: string; enabled: boolean }) =>
      settle(invokePhilAction('agent-access-set', p), parseAccess),
    getPhilGuardrails: (nonprofitId: string) =>
      settle(invokePhilAction('guardrails-get', { nonprofitId }), parseGuardrails),
    updatePhilGuardrails: (p: UpdatePhilGuardrailsInput) =>
      settle(invokePhilAction('guardrails-set', { ...p }), parseGuardrails),
    cancelPhilJob: (p: CancelPhilJobInput) =>
      settle(
        invokePhilAction(p.actorId && !p.jobId ? 'actor-stop' : 'job-cancel', { ...p }),
        parseCancel,
      ),
  };
}
