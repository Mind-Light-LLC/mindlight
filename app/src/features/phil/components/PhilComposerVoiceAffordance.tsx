import React from 'react';
import { AudioLines, Mic } from 'lucide-react';
import {
  PHIL_VOICE_BROWSER_NOTICE,
  PHIL_VOICE_PRICING_HREF,
  PHIL_VOICE_PRICING_LINK_LABEL,
  PHIL_VOICE_UPGRADE_PRIMARY,
} from '../constants/philVoice';
import type { VoicePersona } from '../voice/voiceProtocol';
import { PhilLiveVoiceErrorBanner } from './PhilLiveVoiceErrorBanner';

export type PhilVoiceNoticeKind = 'tier' | 'browser' | null;

export type PhilVoiceComposerConfig = {
  isListening: boolean;
  onMicClick: () => void;
  notice: PhilVoiceNoticeKind;
  onDismissNotice: () => void;
  liveVoice?: {
    show: boolean;
    isLive: boolean;
    isConnecting: boolean;
    persona?: VoicePersona;
    onTogglePersona?: () => void;
    onLiveClick: () => void;
  };
  liveVoiceError?: string | null;
};

/**
 * Active (recording or live) fills the button with the accent and adds a ring,
 * so a running mic is unmistakable. The old soft-gold wash read as hover
 * (2026-12-01).
 */
function voiceIconButtonStyle(active: boolean, blocked: boolean): React.CSSProperties {
  return {
    background: active ? 'var(--ml-color-accent-gold, #8b6c2f)' : 'transparent',
    border: 'none',
    boxShadow: active
      ? '0 0 0 3px color-mix(in srgb, var(--ml-color-accent-gold, #8b6c2f) 28%, transparent)'
      : 'none',
    color: active
      ? 'var(--ml-color-accent-gold-ink, #fdfaf2)'
      : 'var(--ml-color-text-muted, #9b9487)',
    cursor: blocked ? 'not-allowed' : 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: 30,
    height: 30,
    padding: 0,
    borderRadius: '10px',
    transition: 'all 0.15s',
    flexShrink: 0,
    opacity: blocked ? 0.45 : 1,
  };
}

export function PhilVoiceNoticeBanner({
  kind,
  onDismiss,
}: {
  kind: Exclude<PhilVoiceNoticeKind, null>;
  onDismiss: () => void;
}) {
  const body = kind === 'tier' ? PHIL_VOICE_UPGRADE_PRIMARY : PHIL_VOICE_BROWSER_NOTICE;

  return (
    <div
      role="status"
      style={{
        marginBottom: '0.5rem',
        padding: '0.65rem 0.85rem',
        borderRadius: '12px',
        border:
          '1px solid color-mix(in srgb, var(--ml-color-accent-gold, #b8933f) 35%, transparent)',
        background: 'var(--ml-color-accent-gold-soft, rgba(198, 159, 78, 0.08))',
        fontSize: '0.78rem',
        lineHeight: 1.45,
        fontWeight: 600,
        color: 'var(--ml-color-text-primary, #292524)',
      }}
    >
      <div
        style={{
          display: 'flex',
          gap: '0.5rem',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
        }}
      >
        <p style={{ margin: 0, flex: 1 }}>{body}</p>
        <button
          type="button"
          onClick={onDismiss}
          style={{
            flexShrink: 0,
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            fontSize: '0.72rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary, #8b6c2f)',
            padding: '0.1rem 0.25rem',
          }}
        >
          Dismiss
        </button>
      </div>
      {kind === 'tier' ? (
        <a
          href={PHIL_VOICE_PRICING_HREF}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-block',
            marginTop: '0.45rem',
            fontSize: '0.72rem',
            fontWeight: 800,
            color: 'var(--ml-color-text-primary, #8b6c2f)',
            textDecoration: 'underline',
          }}
        >
          {PHIL_VOICE_PRICING_LINK_LABEL}
        </a>
      ) : null}
    </div>
  );
}

export function PhilComposerMicButton({
  readOnly,
  composerLocked,
  isListening,
  onMicClick,
}: {
  readOnly: boolean;
  composerLocked: boolean;
  isListening: boolean;
  onMicClick: () => void;
}) {
  if (readOnly) return null;
  const blocked = composerLocked && !isListening;
  const title = isListening ? 'Stop voice input' : 'Voice input (microphone)';

  return (
    <button
      type="button"
      aria-label={title}
      aria-pressed={isListening}
      title={title}
      onClick={() => {
        if (!blocked) onMicClick();
      }}
      disabled={blocked}
      style={voiceIconButtonStyle(isListening, blocked)}
    >
      <Mic size={16} aria-hidden />
    </button>
  );
}

export function PhilComposerVoicePersonaChip({
  persona,
  disabled = false,
  onToggle,
}: {
  persona: VoicePersona;
  disabled?: boolean;
  onToggle: () => void;
}) {
  const currentLabel = persona === 'philipa' ? 'Philipa' : 'Phil';
  const nextLabel = persona === 'philipa' ? 'Phil' : 'Philipa';
  const ariaLabel = `Voice persona: ${currentLabel}. Switch to ${nextLabel}`;

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={ariaLabel}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onToggle();
      }}
      style={{
        height: 26,
        padding: '0 8px',
        borderRadius: 999,
        fontSize: '0.72rem',
        fontWeight: 700,
        lineHeight: 1,
        border:
          '1px solid color-mix(in srgb, var(--ml-color-accent-gold, #b8933f) 32%, transparent)',
        background: 'var(--ml-color-accent-gold-soft, rgba(198, 159, 78, 0.1))',
        color: 'var(--ml-color-text-primary, #292524)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      {currentLabel}
    </button>
  );
}

export function PhilComposerLiveVoiceButton({
  readOnly,
  composerLocked,
  isLive,
  isConnecting,
  featureDisabled,
  persona = 'phil',
  onTogglePersona,
  onClick,
}: {
  readOnly: boolean;
  composerLocked: boolean;
  isLive: boolean;
  isConnecting: boolean;
  featureDisabled: boolean;
  persona?: VoicePersona;
  onTogglePersona?: () => void;
  onClick: () => void;
}) {
  if (readOnly || featureDisabled) return null;
  const blocked = composerLocked && !isLive && !isConnecting;
  const active = isLive || isConnecting;
  const title = isConnecting
    ? 'Connecting live voice...'
    : isLive
      ? 'Stop live voice'
      : `Live voice with ${persona === 'philipa' ? 'Philipa' : 'Phil'}`;

  return (
    <>
      <button
        type="button"
        aria-label={title}
        title={title}
        onClick={() => {
          if (!blocked) onClick();
        }}
        disabled={blocked}
        style={voiceIconButtonStyle(active, blocked)}
      >
        <AudioLines size={16} aria-hidden />
      </button>
      {onTogglePersona && !active ? (
        <PhilComposerVoicePersonaChip
          persona={persona}
          disabled={blocked}
          onToggle={onTogglePersona}
        />
      ) : null}
    </>
  );
}

export function PhilComposerVoiceBanners({
  voiceComposer,
}: {
  voiceComposer?: PhilVoiceComposerConfig;
}) {
  if (!voiceComposer) return null;
  return (
    <>
      {voiceComposer.notice ? (
        <PhilVoiceNoticeBanner
          kind={voiceComposer.notice}
          onDismiss={voiceComposer.onDismissNotice}
        />
      ) : null}
      {voiceComposer.liveVoiceError ? (
        <PhilLiveVoiceErrorBanner message={voiceComposer.liveVoiceError} />
      ) : null}
    </>
  );
}

export function PhilComposerVoiceButtons({
  readOnly,
  composerLocked,
  voiceComposer,
}: {
  readOnly: boolean;
  composerLocked: boolean;
  voiceComposer?: PhilVoiceComposerConfig;
}) {
  if (!voiceComposer) return null;
  return (
    <>
      {voiceComposer.liveVoice?.show ? (
        <PhilComposerLiveVoiceButton
          readOnly={readOnly}
          composerLocked={composerLocked}
          isLive={voiceComposer.liveVoice.isLive}
          isConnecting={voiceComposer.liveVoice.isConnecting}
          featureDisabled={false}
          persona={voiceComposer.liveVoice.persona}
          onTogglePersona={voiceComposer.liveVoice.onTogglePersona}
          onClick={voiceComposer.liveVoice.onLiveClick}
        />
      ) : null}
      <PhilComposerMicButton
        readOnly={readOnly}
        composerLocked={composerLocked}
        isListening={voiceComposer.isListening}
        onMicClick={voiceComposer.onMicClick}
      />
    </>
  );
}
