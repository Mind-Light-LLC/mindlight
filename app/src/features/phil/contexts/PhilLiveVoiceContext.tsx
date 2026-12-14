import { createContext, useContext, type ReactNode } from 'react';
import type { PhilVoiceNoticeKind } from '../components/PhilComposerVoiceAffordance';
import type { PhilVoiceCallStage } from '../hooks/usePhilSovereignVoiceSession';
import type { VoicePersona } from '../voice/voiceProtocol';

export interface PhilLiveVoiceControllerValue {
  sovereignVoiceEnabled: boolean;
  voiceEntitled: boolean;
  isLive: boolean;
  isConnecting: boolean;
  callStage: PhilVoiceCallStage;
  isMuted: boolean;
  liveError: string | null;
  userTranscript: string;
  assistantTranscript: string;
  voicePersona: VoicePersona;
  setVoicePersona: (persona: VoicePersona) => void;
  togglePersona: () => void;
  onLiveVoiceClick: () => void;
  toggleMute: () => void;
  stopLive: () => void;
  notice: PhilVoiceNoticeKind;
  dismissNotice: () => void;
}

const PhilLiveVoiceContext = createContext<PhilLiveVoiceControllerValue | null>(null);

export function PhilLiveVoiceProvider({
  value,
  children,
}: {
  value: PhilLiveVoiceControllerValue | null;
  children: ReactNode;
}) {
  return <PhilLiveVoiceContext.Provider value={value}>{children}</PhilLiveVoiceContext.Provider>;
}

export function usePhilLiveVoiceContext(): PhilLiveVoiceControllerValue | null {
  return useContext(PhilLiveVoiceContext);
}
