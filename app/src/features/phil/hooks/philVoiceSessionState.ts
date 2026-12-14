import type { VoicePersona, VoiceRelayState } from '../voice/voiceProtocol';
import type {
  PhilSovereignLiveStatus,
  PhilVoiceCallStage,
  VoiceFrameSessionContext,
} from '../voice/voiceSessionHelpers';

export const TOKEN_MISMATCH_CLOSE_CODE = 4401;

export type UsePhilSovereignVoiceSessionArgs = {
  nonprofitId: string | undefined;
  voiceEntitled: boolean;
  featureEnabled: boolean;
  voiceConsentGranted: boolean;
  conversationId: string | null;
  voicePersona?: VoicePersona;
  pageContext?: string | null;
  pageEntityId?: string | null;
  onTeaserAttempt?: () => void;
  onPhilFrame?: (frame: Record<string, unknown>) => void;
  onUserUtteranceFinal?: (utterance: { utteranceId: string; text: string }) => void;
  onAssistantReplyStream?: (turn: { turnId: string; text: string }) => void;
  onAssistantTurnResult?: (turn: {
    turnId: string;
    payload: Record<string, unknown>;
  }) => void | Promise<void>;
  syncVoiceRecapToThread?: boolean;
};

export function computeCallStage(
  liveStatus: PhilSovereignLiveStatus,
  relayState: VoiceRelayState,
  isThinking: boolean,
  isMuted: boolean,
): PhilVoiceCallStage {
  if (liveStatus === 'error' || relayState === 'error') return 'error';
  if (liveStatus === 'connecting' || relayState === 'connecting') return 'connecting';
  if (liveStatus !== 'live') return 'idle';
  if (relayState === 'speaking') return 'speaking';
  if (relayState === 'thinking' || isThinking) return 'thinking';
  return isMuted ? 'muted' : 'listening';
}

export function createInitialVoiceFrameContext(): VoiceFrameSessionContext {
  return {
    finalUtterances: [],
    partialUtterances: new Map(),
    hasAssistantReplied: false,
    assistantTranscript: '',
    activeReplyTurnId: null,
    lastServerError: null,
  };
}
