import { MessageSquare, Mic, MicOff, PhoneOff } from 'lucide-react';
import type { PhilVoiceCallStage } from '../../hooks/usePhilSovereignVoiceSession';
import type { VoicePersona } from '../../voice/voiceProtocol';
import { PhilVoiceBeacon } from './PhilVoiceBeacon';
import type { PhilVoiceBeaconState } from './philVoiceBeaconState';

export interface PhilPillBarLiveVoiceProps {
  isLive: boolean;
  isConnecting: boolean;
  callStage: PhilVoiceCallStage;
  isMuted: boolean;
  liveError: string | null;
  userTranscript: string;
  assistantTranscript: string;
  persona?: VoicePersona;
  onSelectPersona?: (persona: VoicePersona) => void;
  onToggleMute: () => void;
  onStopLive: () => void;
}

export interface PhilPillBarLiveVoiceRowProps extends PhilPillBarLiveVoiceProps {
  onOpen: () => void;
}

function mapStageToBeaconState(stage: PhilVoiceCallStage, hasError: boolean): PhilVoiceBeaconState {
  if (hasError || stage === 'error') return 'error';
  switch (stage) {
    case 'connecting':
    case 'thinking':
      return 'connecting';
    case 'speaking':
      return 'speaking';
    case 'muted':
      return 'paused';
    case 'listening':
    case 'idle':
    default:
      return 'listening';
  }
}

function resolveStatusLabel(stage: PhilVoiceCallStage, liveError: string | null): string {
  if (liveError) return liveError;
  switch (stage) {
    case 'connecting':
      return 'Connecting to Phil...';
    case 'thinking':
      return 'Phil is thinking...';
    case 'speaking':
      return 'Phil is speaking';
    case 'muted':
      return 'Microphone muted';
    case 'error':
      return 'Voice connection error';
    case 'listening':
    case 'idle':
    default:
      return 'Phil is listening';
  }
}

export function PhilPillBarLiveVoiceRow({
  callStage,
  isMuted,
  liveError,
  userTranscript,
  assistantTranscript,
  onToggleMute,
  onStopLive,
  onOpen,
}: PhilPillBarLiveVoiceRowProps) {
  const beaconState = mapStageToBeaconState(callStage, Boolean(liveError));
  const statusLabel = resolveStatusLabel(callStage, liveError);
  const cleanedUser = userTranscript.trim();
  const cleanedAssistant = assistantTranscript.trim();
  const hasCaptions = cleanedUser.length > 0 || cleanedAssistant.length > 0;
  const muteLabel = isMuted ? 'Unmute microphone' : 'Mute microphone';

  return (
    <div
      data-testid="phil-pill-bar-live-voice"
      style={{ display: 'flex', flexDirection: 'column', width: '100%', minWidth: 0 }}
    >
      {hasCaptions ? (
        <div
          role="log"
          aria-live="polite"
          data-testid="phil-pill-bar-live-voice-captions"
          style={{
            background: 'var(--isl-control)',
            borderRadius: 16,
            padding: '6px 12px',
            marginBottom: 6,
            fontSize: 13,
            lineHeight: 1.4,
            color: 'var(--isl-ink)',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          {cleanedUser ? (
            <div>
              <strong>You:</strong> {cleanedUser}
            </div>
          ) : null}
          {cleanedAssistant ? (
            <div>
              <strong>Phil:</strong> {cleanedAssistant}
            </div>
          ) : null}
        </div>
      ) : null}

      <div
        style={{
          minHeight: 42,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '0 4px',
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            minWidth: 0,
            flex: '1 1 auto',
          }}
        >
          <span
            data-testid="phil-pill-bar-live-voice-beacon-slot"
            style={{
              width: 48,
              height: 42,
              flex: '0 0 48px',
              display: 'grid',
              placeItems: 'center',
              position: 'relative',
            }}
          >
            <PhilVoiceBeacon state={beaconState} />
          </span>
          <span
            role="status"
            aria-live="polite"
            style={{
              fontSize: 14,
              fontWeight: 600,
              color: 'var(--isl-ink)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              minWidth: 0,
            }}
          >
            {statusLabel}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={onOpen}
            aria-label="Open your conversation with Phil"
            title="Open your conversation with Phil"
            style={{
              width: 36,
              height: 36,
              padding: 0,
              borderRadius: 999,
              border: 'none',
              background: 'var(--isl-control)',
              color: 'var(--isl-status-ink)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MessageSquare size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-pressed={isMuted}
            aria-label={muteLabel}
            title={muteLabel}
            onClick={onToggleMute}
            style={{
              width: 36,
              height: 36,
              padding: 0,
              borderRadius: 999,
              border: 'none',
              background: isMuted ? 'var(--isl-send-fill)' : 'var(--isl-control)',
              color: isMuted ? 'var(--isl-send-ink)' : 'var(--isl-status-ink)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {isMuted ? (
              <MicOff size={16} aria-hidden="true" />
            ) : (
              <Mic size={16} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            aria-label="End voice call"
            title="End voice call"
            onClick={onStopLive}
            style={{
              height: 36,
              padding: '0 12px',
              borderRadius: 999,
              border: '1px solid var(--isl-border-strong)',
              background: 'var(--isl-control)',
              color: 'var(--isl-ink)',
              fontSize: 13,
              fontWeight: 700,
              fontFamily: 'inherit',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <PhoneOff size={15} aria-hidden="true" />
            <span>End</span>
          </button>
        </div>
      </div>
    </div>
  );
}
