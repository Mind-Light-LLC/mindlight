import { Mic, MicOff, PhoneOff } from 'lucide-react';
import { usePhilMainColumnMaxPx } from '@contexts/DashboardChromePrefsContext';
import { neutralGlass } from '@styles/accentGlass';
import type { PhilVoiceCallStage } from '../hooks/usePhilSovereignVoiceSession';
import type { VoicePersona } from '../voice/voiceProtocol';
import { PhilVoiceBeacon } from './pill-bar/PhilVoiceBeacon';
import type { PhilVoiceBeaconState } from './pill-bar/philVoiceBeaconState';

export interface PhilLiveVoiceCallStripProps {
  callStage: PhilVoiceCallStage;
  persona?: VoicePersona;
  isMuted: boolean;
  userTranscript: string;
  assistantTranscript: string;
  onSelectPersona?: (persona: VoicePersona) => void;
  onToggleMute: () => void;
  onStopLive: () => void;
}

function mapCallStageToBeaconState(stage: PhilVoiceCallStage): PhilVoiceBeaconState {
  switch (stage) {
    case 'connecting':
    case 'thinking':
      return 'connecting';
    case 'speaking':
      return 'speaking';
    case 'muted':
      return 'paused';
    case 'error':
      return 'error';
    case 'listening':
    case 'idle':
    default:
      return 'listening';
  }
}

function resolveStatusLabel(stage: PhilVoiceCallStage): string {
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

export function PhilLiveVoiceCallStrip({
  callStage,
  isMuted,
  userTranscript,
  assistantTranscript,
  onToggleMute,
  onStopLive,
}: PhilLiveVoiceCallStripProps) {
  const philMainColumnMaxPx = usePhilMainColumnMaxPx();
  const glass = neutralGlass('surface');
  const beaconState = mapCallStageToBeaconState(callStage);
  const statusLabel = resolveStatusLabel(callStage);
  const cleanedUser = userTranscript.trim();
  const cleanedAssistant = assistantTranscript.trim();
  const hasCaptions = cleanedUser.length > 0 || cleanedAssistant.length > 0;
  const muteLabel = isMuted ? 'Unmute microphone' : 'Mute microphone';

  return (
    <div
      data-testid="phil-live-voice-call-strip"
      style={{
        padding: '0.45rem 1rem 0',
        width: '100%',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          ...glass,
          maxWidth: philMainColumnMaxPx,
          margin: '0 auto',
          width: '100%',
          borderRadius: 16,
          padding: '0.6rem 0.8rem',
          display: 'flex',
          flexDirection: 'column',
          gap: hasCaptions ? '0.45rem' : 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.65rem',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.55rem',
              minWidth: 0,
            }}
          >
            <PhilVoiceBeacon state={beaconState} />
            <span
              role="status"
              aria-live="polite"
              style={{
                fontSize: '0.82rem',
                fontWeight: 700,
                color: 'var(--ml-color-text-primary, #292524)',
                letterSpacing: '-0.01em',
              }}
            >
              {statusLabel}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              flexShrink: 0,
            }}
          >
            <button
              type="button"
              aria-pressed={isMuted}
              aria-label={muteLabel}
              title={muteLabel}
              onClick={onToggleMute}
              style={{
                height: 28,
                width: 28,
                padding: 0,
                borderRadius: 999,
                border: isMuted
                  ? '1px solid color-mix(in srgb, var(--ml-color-accent-gold, #b8933f) 45%, transparent)'
                  : '1px solid color-mix(in srgb, var(--ml-color-text-muted, #78716c) 25%, transparent)',
                background: isMuted
                  ? 'var(--ml-color-accent-gold-soft, rgba(198, 159, 78, 0.2))'
                  : 'transparent',
                color: 'var(--ml-color-text-primary, #292524)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isMuted ? <MicOff size={14} aria-hidden /> : <Mic size={14} aria-hidden />}
            </button>

            <button
              type="button"
              aria-label="End live voice"
              title="End live voice"
              onClick={onStopLive}
              style={{
                height: 28,
                padding: '0 10px',
                borderRadius: 999,
                border: '1px solid rgba(185, 28, 28, 0.3)',
                background: 'rgba(185, 28, 28, 0.08)',
                color: 'var(--ml-color-danger-ink, #7f1d1d)',
                fontSize: '0.73rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              <PhoneOff size={14} aria-hidden />
              <span>End</span>
            </button>
          </div>
        </div>

        {hasCaptions ? (
          <div
            data-testid="phil-live-voice-captions"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.2rem',
              paddingTop: '0.35rem',
              borderTop:
                '1px solid color-mix(in srgb, var(--ml-color-text-muted, #78716c) 16%, transparent)',
              fontSize: '0.77rem',
              lineHeight: 1.4,
            }}
          >
            {cleanedUser ? (
              <div style={{ color: 'var(--ml-color-text-muted, #57534e)' }}>
                <strong style={{ color: 'var(--ml-color-text-primary, #292524)' }}>You:</strong>{' '}
                {cleanedUser}
              </div>
            ) : null}
            {cleanedAssistant ? (
              <div style={{ color: 'var(--ml-color-text-primary, #292524)' }}>
                <strong>Phil:</strong> {cleanedAssistant}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
