/**
 * Phil v3 one-shot turn helper for non-dashboard feature callers.
 *
 * The dashboard reaches v3 through `assistantSessionV3` (streaming + tactical
 * shape). Plain feature surfaces (donor brief, grant editor, campaign drafting,
 * the workflow CTA) only need "send a prompt, get the validated envelope back"
 * with NO streaming and NO tactical shaping. This helper is that primitive: it
 * calls the same `phil-v3` Edge function via `intelligenceApi.philV3Chat`
 * (sync, no stream) and returns a typed {@link PhilEnvelope} (or an error),
 * so each caller reads `envelope.message.text` / `envelope.artifacts.cards`
 * without re-implementing envelope coercion.
 *
 * Terminal statuses (`completed` | `blocked` | `clarify` | `abstained`) all come
 * back as a normal envelope; the caller decides how to surface a non-`completed`
 * turn (typically: show `message.text`, render nothing structured). A transport
 * error (network / Edge 5xx) returns `{ envelope: null, error }`.
 *
 * No `any`. See `docs/engineering/PHIL_V3_SPEC.md`.
 */

import { isPhilEnvelope, type PhilEnvelope } from '@/types/philEnvelope';
import type { ApiResponse } from '../../apiClientTypes';

/** Params for a one-shot v3 text turn (subset of the `philV3Chat` body). */
export interface PhilTextTurnParams {
  nonprofitId: string;
  prompt: string;
  history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  conversationId?: string | null;
  /** Optional campaign focus; forwarded to the Edge body so `campaign_draft` reads `ctx.extra.campaignId`. */
  campaignId?: string | null;
  /** Optional grant anchor; forwarded so `loi_draft` / `grant_draft` read `ctx.extra.opportunityId`. */
  opportunityId?: string | null;
  /** Optional foundation anchor; forwarded so `loi_draft` reads `ctx.extra.foundationId`. */
  foundationId?: string | null;
  /** Optional org display name; forwarded so `loi_draft` frames the letter (`ctx.extra.organizationName`). */
  organizationName?: string | null;
  clientDebugId?: string | null;
}

/** Result of a one-shot v3 text turn. `envelope` is null only on a transport error. */
export interface PhilTextTurnResult {
  envelope: PhilEnvelope | null;
  error: Error | null;
}

/** The slice of `intelligenceApi` this helper needs (keeps it independent of the full getter). */
type PhilChatFn = (params: {
  nonprofitId: string;
  prompt: string;
  history?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  conversationId?: string | null;
  campaignId?: string | null;
  opportunityId?: string | null;
  foundationId?: string | null;
  organizationName?: string | null;
  clientDebugId?: string | null;
  providerHint?: 'anthropic';
  stream?: boolean;
}) => Promise<ApiResponse>;

/**
 * Run a single, non-streaming `phil-v3` turn and return the validated envelope.
 * Coerces the raw Edge body with the structural guard so a malformed body
 * surfaces as a clear error rather than an untyped object.
 */
export async function requestPhilTextTurn(
  philV3Chat: PhilChatFn,
  params: PhilTextTurnParams,
): Promise<PhilTextTurnResult> {
  const { data, error } = await philV3Chat({
    nonprofitId: params.nonprofitId,
    prompt: params.prompt,
    history: params.history,
    conversationId: params.conversationId ?? null,
    campaignId: params.campaignId ?? null,
    opportunityId: params.opportunityId ?? null,
    foundationId: params.foundationId ?? null,
    organizationName: params.organizationName ?? null,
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
