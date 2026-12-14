/**
 * usePhilProgramDraftCreate: binds the governed `assistantActions.execute`
 * write path + the active workspace into one `create(draft)` function for
 * `PhilProgramDraftAction`.
 *
 * Governance: `program-create` is in WRITE_ACTIONS, so a Phil-originated call
 * would draft a pending work item. Here a HUMAN is clicking "Generate this
 * program" in trusted UI — the click IS the approval — so the trusted-UI escape
 * hatch (`skipApproval` + `allowUnsafePayloadKeys`) runs the handler
 * immediately and still emits an audit row on the execution path (same pattern
 * as the Programs workspace publish button). A model can never reach this
 * branch with the bypass set: model tool cards pass `fromAiToolSuggestion`,
 * which strips both flags in `sanitizeToolOriginatedAssistantPayload`.
 *
 * A blocked/failed result (capability gate, duplicate idempotency key, server
 * error) is returned as `success: false` with the reason text so the action
 * row can surface it honestly. No `any`.
 */

import { useCallback } from 'react';
import { assistantActions, type AssistantActionResult } from '@api';
import type { ProgramDesignDraft } from '../utils/parseProgramDesignFromChat';

export type PhilProgramDraftCreate = (draft: ProgramDesignDraft) => Promise<AssistantActionResult>;

export type PhilProgramDraftAudit = {
  userId?: string | null;
  userEmail?: string | null;
  userName?: string | null;
  conversationId?: string | null;
};

export function usePhilProgramDraftCreate(
  nonprofitId: string | null | undefined,
  audit: PhilProgramDraftAudit,
): PhilProgramDraftCreate {
  const { userId, userEmail, userName, conversationId } = audit;
  return useCallback<PhilProgramDraftCreate>(
    async (draft) => {
      const npId = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
      if (!npId) {
        return { success: false, data: null, message: 'No workspace is selected.' };
      }
      return assistantActions.execute(
        'program-create',
        { ...draft.payload, skipApproval: true },
        npId,
        {
          userId: userId || undefined,
          userEmail: userEmail || undefined,
          userName: userName || undefined,
          conversationId: conversationId || null,
          assistantKey: 'programs',
        },
        { allowUnsafePayloadKeys: true },
      );
    },
    [nonprofitId, userId, userEmail, userName, conversationId],
  );
}
