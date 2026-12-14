/**
 * Public barrel and unified inbound turn orchestrator for 1-by-1 text and
 * voice-leapfrog phone questionnaires across iMessage, SMS, and WhatsApp (Edge / Deno).
 * Strict TypeScript. Zero `any`. Zero em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { advanceQuestionnaireSession, isSessionActiveForTurn } from './engine.ts';
import {
  extractJoinFormToken,
  loadLatestQuestionnaireSession,
  normalizeE164Phone,
  saveQuestionnaireSession,
  startSessionFromJoinCommand,
} from './store.ts';
import type { PhoneQuestionnaireTransport } from './types.ts';
import { persistConfirmedQuestionnaireResponse } from './writeback.ts';

export * from './copy.ts';
export * from './dispatch.ts';
export * from './engine.ts';
export * from './parser.ts';
export * from './store.ts';
export * from './types.ts';
export * from './writeback.ts';

export interface InboundQuestionnaireTurnOutcome {
  readonly handled: boolean;
  readonly replyParts: string[];
  readonly nonprofitId: string | null;
  readonly suggestedTapback?: string | null;
  readonly formResponseId?: string | null;
}

/**
 * Check whether an inbound phone turn either:
 *   1. Starts a published questionnaire via `JOIN <shortCodeOrUuid>`, or
 *   2. Advances an active `PhoneQuestionnaireSessionV1` (1-by-1 text, voice leapfrog,
 *      `BACK`, `SKIP`, `CANCEL`, `YES`/👍 confirmation, or `ADD` household member).
 */
export async function handleInboundPhoneQuestionnaireTurn(
  client: SupabaseClient,
  args: {
    phone: string;
    text: string;
    transport: PhoneQuestionnaireTransport;
    linePhone?: string | null;
    nowIso?: string;
  },
): Promise<InboundQuestionnaireTurnOutcome> {
  const cleanPhone = normalizeE164Phone(args.phone);
  const text = args.text.trim();
  if (!cleanPhone || !text) {
    return { handled: false, replyParts: [], nonprofitId: null };
  }
  const nowIso = args.nowIso ?? new Date().toISOString();

  // 1. Explicit `JOIN <codeOrId>` always opens the requested published form
  const joinToken = extractJoinFormToken(text);
  if (joinToken) {
    const started = await startSessionFromJoinCommand(client, {
      phone: cleanPhone,
      token: joinToken,
      transport: args.transport,
      nowIso,
    });
    if (started) {
      return {
        handled: true,
        replyParts: [started.openingPrompt],
        nonprofitId: started.session.nonprofitId,
        suggestedTapback: '👍',
      };
    }
  }

  // 2. Active session for this phone
  const stored = await loadLatestQuestionnaireSession(client, cleanPhone);
  if (!stored || !isSessionActiveForTurn(stored.session, text, Date.parse(nowIso))) {
    return { handled: false, replyParts: [], nonprofitId: null };
  }

  const stepped = advanceQuestionnaireSession(
    { ...stored.session, transport: args.transport },
    text,
    nowIso,
    args.linePhone,
  );
  if (!stepped.handled) {
    return { handled: false, replyParts: [], nonprofitId: null };
  }

  let responseId: string | null = null;
  if (stepped.persistPayload) {
    const writeRes = await persistConfirmedQuestionnaireResponse(
      client,
      stepped.persistPayload,
      nowIso,
    );
    if (!writeRes.ok) {
      return {
        handled: true,
        replyParts: [writeRes.error ?? 'Could not save your questionnaire response right now.'],
        nonprofitId: stored.session.nonprofitId,
      };
    }
    responseId = writeRes.formResponseId;
  }

  const sessionToSave = responseId
    ? { ...stepped.nextSession, lastResponseId: responseId }
    : stepped.nextSession;
  await saveQuestionnaireSession(client, sessionToSave, stored.rowId);

  return {
    handled: true,
    replyParts: stepped.replyParts,
    nonprofitId: sessionToSave.nonprofitId,
    suggestedTapback: stepped.suggestedTapback ?? null,
    formResponseId: responseId,
  };
}
