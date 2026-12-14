import { useCallback } from 'react';
import { usePhilMessagesSetter } from '../contexts/PhilStateContext';
import type { PhilMessage } from '../types';
import type { ExtractedVoiceTurnResult } from './philVoiceTurnResult';

export interface VoiceTurnResultSyncExtras {
  lamExecution?: unknown;
  uiActions?: PhilMessage['uiActions'];
}

export type ResolveVoiceTurnExtras = (ctx: {
  turnId: string;
  payload: Record<string, unknown>;
  extracted: ExtractedVoiceTurnResult;
}) =>
  | Promise<VoiceTurnResultSyncExtras | undefined | null>
  | VoiceTurnResultSyncExtras
  | undefined
  | null;

export function usePhilVoiceThreadSync() {
  const setMessages = usePhilMessagesSetter();

  const onUserUtteranceFinal = useCallback(
    ({ text }: { utteranceId: string; text: string }) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      setMessages((prev) => [...prev, { role: 'user', content: cleaned }]);
    },
    [setMessages],
  );

  const onAssistantReplyStream = useCallback(
    ({ turnId, text }: { turnId: string; text: string }) => {
      setMessages((prev) => {
        const existingIdx = prev.findIndex(
          (msg) => msg.role === 'assistant' && msg.voiceTurnId === turnId,
        );
        if (existingIdx === -1) {
          return [...prev, { role: 'assistant', content: text, voiceTurnId: turnId }];
        }
        return prev.map((msg, idx) => (idx === existingIdx ? { ...msg, content: text } : msg));
      });
    },
    [setMessages],
  );

  const onAssistantTurnResult = useCallback(
    async (
      { turnId, payload }: { turnId: string; payload: Record<string, unknown> },
      resolveExtras?: ResolveVoiceTurnExtras,
    ) => {
      // eslint-disable-next-line no-restricted-syntax -- lazy-load block/verdict envelope normalizers only when a voice turn completes
      const { extractVoiceTurnResult } = await import('./philVoiceTurnResult');
      const extracted = extractVoiceTurnResult(payload);
      const extras = resolveExtras
        ? ((await resolveExtras({ turnId, payload, extracted })) ?? undefined)
        : undefined;
      setMessages((prev) => {
        const existingIdx = prev.findIndex(
          (msg) => msg.role === 'assistant' && msg.voiceTurnId === turnId,
        );
        const applyExtracted = (base: PhilMessage): PhilMessage => ({
          ...base,
          assistantRunId: turnId,
          voiceTurnId: turnId,
          content: extracted.text || base.content,
          ...(extracted.draftAction !== null ? { draftAction: extracted.draftAction } : {}),
          ...(extracted.taskActions !== undefined ? { taskActions: extracted.taskActions } : {}),
          ...(extracted.cards !== undefined ? { cards: extracted.cards } : {}),
          ...(extracted.blocks !== undefined ? { blocks: extracted.blocks } : {}),
          ...(extracted.clarifyQuestions !== undefined
            ? { clarifyQuestions: extracted.clarifyQuestions }
            : {}),
          ...(extracted.evidenceVerdict !== undefined
            ? { evidenceVerdict: extracted.evidenceVerdict }
            : {}),
          ...(extras?.lamExecution !== undefined ? { lamExecution: extras.lamExecution } : {}),
          ...(extras?.uiActions !== undefined ? { uiActions: extras.uiActions } : {}),
        });
        if (existingIdx === -1) {
          return [
            ...prev,
            applyExtracted({ role: 'assistant', content: extracted.text, voiceTurnId: turnId }),
          ];
        }
        return prev.map((msg, idx) => (idx === existingIdx ? applyExtracted(msg) : msg));
      });
      return extracted;
    },
    [setMessages],
  );

  return {
    onUserUtteranceFinal,
    onAssistantReplyStream,
    onAssistantTurnResult,
  };
}
