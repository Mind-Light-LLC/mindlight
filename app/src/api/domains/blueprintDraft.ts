/**
 * `@api` domain client for the `blueprint-draft` Edge Function.
 *
 * Fetches the nonprofit's live Org Understanding snapshot (for curating
 * workspace tabs and Blueprint sheets) and triggers single-shot structured-JSON
 * Phil drafting grounded in recent conversations, season, org memory, and past
 * campaigns.
 */
import { supabase } from '@lib/supabaseClient';

export interface BlueprintDraftRequest {
  nonprofitId: string;
  mode: 'fundraising' | 'goal' | 'initiative';
  campaignType?: string | null;
  programId?: string | null;
}

export interface BlueprintDraftResponse {
  ok: boolean;
  mode?: 'llm' | 'parse_fallback' | 'unconfigured';
  understanding?: Record<string, unknown> | null;
  draft?: Record<string, unknown> | null;
  latencyMs?: number;
  error?: string;
}

export interface BlueprintUnderstandingResponse {
  ok: boolean;
  understanding?: Record<string, unknown> | null;
  error?: string;
}

export async function fetchOrgUnderstanding(
  nonprofitId: string,
): Promise<BlueprintUnderstandingResponse> {
  if (!supabase || !nonprofitId) {
    return { ok: false, understanding: null, error: 'Not configured' };
  }
  const { data, error } = await supabase.functions.invoke('blueprint-draft', {
    body: { action: 'understanding', nonprofitId },
  });
  if (error) {
    return { ok: false, understanding: null, error: error.message };
  }
  const payload = (data ?? {}) as BlueprintUnderstandingResponse;
  return {
    ok: Boolean(payload.ok),
    understanding: payload.understanding ?? null,
    error: payload.error,
  };
}

export async function requestBlueprintDraft(
  request: BlueprintDraftRequest,
): Promise<BlueprintDraftResponse> {
  if (!supabase || !request.nonprofitId) {
    return { ok: false, draft: null, error: 'Not configured' };
  }
  const { data, error } = await supabase.functions.invoke('blueprint-draft', {
    body: {
      action: 'draft',
      nonprofitId: request.nonprofitId,
      mode: request.mode,
      campaignType: request.campaignType ?? null,
      programId: request.programId ?? null,
    },
  });
  if (error) {
    return { ok: false, draft: null, error: error.message };
  }
  const payload = (data ?? {}) as BlueprintDraftResponse;
  return {
    ok: Boolean(payload.ok),
    mode: payload.mode,
    understanding: payload.understanding ?? null,
    draft: payload.draft ?? null,
    latencyMs: payload.latencyMs,
    error: payload.error,
  };
}
