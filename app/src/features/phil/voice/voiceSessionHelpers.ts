import { parseVoiceServerFrame, type VoiceRelayState } from './voiceProtocol';

export type PhilSovereignLiveStatus = 'idle' | 'connecting' | 'live' | 'error';

export type PhilVoiceCallStage =
  'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'muted' | 'error';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function resolveConversationUuid(conversationId: string | null): string {
  const trimmed = conversationId?.trim() ?? '';
  return trimmed && UUID_RE.test(trimmed) ? trimmed : crypto.randomUUID();
}

export function isPlainVoiceRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export interface VoiceFrameSessionContext {
  finalUtterances: string[];
  partialUtterances: Map<string, string>;
  hasAssistantReplied: boolean;
  assistantTranscript: string;
  activeReplyTurnId: string | null;
  lastServerError: string | null;
}

export interface VoiceFrameSessionEffects {
  setBoundConversationId: (id: string) => void;
  setRelayState: (state: VoiceRelayState) => void;
  setIsThinking: (thinking: boolean) => void;
  setUserTranscript: (text: string) => void;
  setAssistantTranscript: (text: string) => void;
  setLiveError: (message: string) => void;
  cancelPlayback: () => void;
  onPhilFrame?: (frame: Record<string, unknown>) => void;
  onUserUtteranceFinal?: (utterance: { utteranceId: string; text: string }) => void;
  onAssistantReplyStream?: (turn: { turnId: string; text: string }) => void;
  onAssistantTurnResult?: (turn: {
    turnId: string;
    payload: Record<string, unknown>;
  }) => void | Promise<void>;
}

export function applyVoiceServerTextFrame(
  raw: string,
  ctx: VoiceFrameSessionContext,
  effects: VoiceFrameSessionEffects,
): void {
  const frame = parseVoiceServerFrame(raw);
  if (!frame) return;

  switch (frame.type) {
    case 'ready':
      effects.setBoundConversationId(frame.conversationId);
      break;
    case 'state':
      if (frame.state === 'thinking') {
        effects.setIsThinking(true);
      } else if (
        frame.state === 'listening' ||
        frame.state === 'idle' ||
        frame.state === 'speaking' ||
        frame.state === 'error'
      ) {
        effects.setIsThinking(false);
      }
      effects.setRelayState(frame.state);
      break;
    case 'transcript': {
      if (ctx.hasAssistantReplied) {
        ctx.finalUtterances = [];
        ctx.partialUtterances.clear();
        ctx.hasAssistantReplied = false;
      }
      const cleaned = frame.text.trim();
      if (frame.final) {
        ctx.partialUtterances.delete(frame.utteranceId);
        if (cleaned) {
          ctx.finalUtterances.push(cleaned);
          ctx.assistantTranscript = '';
          ctx.activeReplyTurnId = null;
          effects.setIsThinking(true);
          effects.setAssistantTranscript('');
          effects.onUserUtteranceFinal?.({ utteranceId: frame.utteranceId, text: cleaned });
        }
      } else if (cleaned) {
        ctx.partialUtterances.set(frame.utteranceId, cleaned);
      } else {
        ctx.partialUtterances.delete(frame.utteranceId);
      }
      effects.setUserTranscript(
        [...ctx.finalUtterances, ...Array.from(ctx.partialUtterances.values())]
          .filter(Boolean)
          .join(' '),
      );
      break;
    }
    case 'reply_text':
      ctx.hasAssistantReplied = true;
      if (frame.turnId !== ctx.activeReplyTurnId) {
        ctx.assistantTranscript = '';
        ctx.activeReplyTurnId = frame.turnId;
      }
      effects.setIsThinking(false);
      ctx.assistantTranscript += frame.delta;
      effects.setAssistantTranscript(ctx.assistantTranscript);
      effects.onAssistantReplyStream?.({
        turnId: frame.turnId,
        text: ctx.assistantTranscript,
      });
      break;
    case 'phil_frame':
      effects.onPhilFrame?.(frame.frame);
      if (frame.frame.type === 'result' && isPlainVoiceRecord(frame.frame.payload)) {
        ctx.hasAssistantReplied = true;
        effects.setIsThinking(false);
        void effects.onAssistantTurnResult?.({
          turnId: frame.turnId,
          payload: frame.frame.payload,
        });
      }
      break;
    case 'response.cancel':
      effects.setIsThinking(false);
      effects.cancelPlayback();
      break;
    case 'error':
      ctx.lastServerError = frame.message;
      effects.setLiveError(frame.message);
      break;
  }
}
