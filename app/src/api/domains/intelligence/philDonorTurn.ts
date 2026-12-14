/**
 * Phil v3 one-shot turn helper for authenticated Donor Portal callers (`/giving`).
 *
 * Calls the `phil` Edge function with `callerScope: 'donor_portal'` and
 * `pageContext: 'giving'`, enforcing structural donor read-only scoping on the
 * server while returning a validated `PhilV3Envelope`.
 *
 * Strict TypeScript, no `any`, no em dashes.
 */

import api from '@api/client';
import { isPhilEnvelope } from '@/types/philEnvelope';
import type { ApiResponse } from '../../apiClientTypes';
import { PHIL_SUPABASE_FUNCTION } from './philSupabaseFunctionNames';
import type { PhilTextTurnResult } from './philTextTurn';

/** Per-profile dark capability gating live Donor <-> Phil chat in `/giving` (D-2026-10-06a). */
export const DONOR_PHIL_LIVE_CAPABILITY = 'feature:donor_phil_live' as const;

export function hasDonorPhilLiveCapability(capabilities?: readonly string[] | null): boolean {
  return Array.isArray(capabilities) && capabilities.includes(DONOR_PHIL_LIVE_CAPABILITY);
}

export interface PhilDonorTurnParams {
  prompt: string;
  /** Optional explicit nonprofit filter; omit or pass null for portfolio-wide donor turns. */
  nonprofitId?: string | null;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  conversationId?: string | null;
  clientDebugId?: string | null;
}

type DonorChatInvokeFn = (payload: Record<string, unknown>) => Promise<ApiResponse>;

export async function requestPhilDonorTurn(
  invokeChat: DonorChatInvokeFn,
  params: PhilDonorTurnParams,
): Promise<PhilTextTurnResult> {
  const trimmedNonprofit = typeof params.nonprofitId === 'string' ? params.nonprofitId.trim() : '';
  const { data, error } = await invokeChat({
    action: 'chat',
    callerScope: 'donor_portal',
    pageContext: 'giving',
    ...(trimmedNonprofit ? { nonprofitId: trimmedNonprofit } : {}),
    prompt: params.prompt,
    ...(params.history && params.history.length > 0 ? { history: params.history } : {}),
    conversationId: params.conversationId ?? null,
    clientDebugId: params.clientDebugId ?? null,
    providerHint: 'anthropic',
    stream: false,
  });

  if (error) {
    return { envelope: null, error: error instanceof Error ? error : new Error(String(error)) };
  }

  if (!isPhilEnvelope(data)) {
    return { envelope: null, error: new Error('Phil v3 returned an unexpected response shape.') };
  }

  return { envelope: data, error: null };
}

export function philDonorTurn(params: PhilDonorTurnParams): Promise<PhilTextTurnResult> {
  return requestPhilDonorTurn((payload) => api.invoke(PHIL_SUPABASE_FUNCTION, payload), params);
}
