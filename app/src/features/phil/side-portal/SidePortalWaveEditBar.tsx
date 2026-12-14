/**
 * OpenAI / Harvey-style glowing wave edit bar for the Side Portal live report
 * editor. Zero orb; renders a softly glowing luminous pill with an animated
 * 6-bar waveform, voice-to-edit mic button (via @features/voice), text input,
 * and Apply button so staff can speak or type live edits to Phil. No em dashes.
 */
import React, { useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useVoiceDictation } from '@features/voice';

export interface SidePortalWaveEditBarProps {
  isStreaming: boolean;
  onApplyInstruction: (instruction: string) => void;
}

export function SidePortalWaveEditBar({
  isStreaming,
  onApplyInstruction,
}: SidePortalWaveEditBarProps) {
  const [instruction, setInstruction] = useState('');
  const [interimText, setInterimText] = useState('');

  const voice = useVoiceDictation(
    (transcript) => {
      const cleaned = transcript.trim();
      setInterimText('');
      if (!cleaned) return;
      setInstruction((prev) => (prev.trim() ? `${prev.trim()} ${cleaned}` : cleaned));
    },
    {
      interimResults: true,
      onInterimTranscript: setInterimText,
    },
  );

  const isListening = voice.isListening;
  const isActive = isListening || isStreaming;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = instruction.trim();
    if (!trimmed || isStreaming) return;
    onApplyInstruction(trimmed);
    setInstruction('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="side-portal-wave-edit-bar"
      data-active={isActive ? 'true' : 'false'}
      className="ml-sp-wave-bar"
    >
      <span className="ml-sp-wave-bars" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </span>

      <input
        type="text"
        data-testid="side-portal-wave-input"
        aria-label="Speak or type to edit this report live"
        placeholder={
          isListening
            ? interimText || 'Listening... speak your report edit'
            : 'Speak or type to edit this report live...'
        }
        value={instruction}
        onChange={(e) => setInstruction(e.target.value)}
        disabled={isStreaming}
        style={{
          flex: 1,
          minWidth: 0,
          border: 0,
          outline: 'none',
          background: 'transparent',
          color: 'var(--ml-color-text-primary)',
          fontSize: '12px',
          fontFamily: 'inherit',
        }}
      />

      <button
        type="button"
        data-testid="side-portal-wave-mic"
        aria-label={isListening ? 'Stop voice editing' : 'Voice to edit'}
        aria-pressed={isListening}
        title={isListening ? 'Stop voice editing' : 'Speak to edit'}
        disabled={isStreaming || !voice.speechSupported}
        onClick={() => {
          if (isListening) voice.stopListening();
          else voice.start();
        }}
        style={{
          width: '26px',
          height: '26px',
          borderRadius: '999px',
          border: isListening
            ? '1px solid var(--ml-color-accent-gold)'
            : '1px solid var(--ml-color-border-subtle)',
          background: isListening
            ? 'color-mix(in srgb, var(--ml-color-accent-gold) 16%, transparent)'
            : 'var(--ml-color-bg-surface)',
          color: 'var(--ml-color-text-primary)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: voice.speechSupported && !isStreaming ? 'pointer' : 'default',
          opacity: voice.speechSupported ? 1 : 0.45,
          padding: 0,
          flexShrink: 0,
        }}
      >
        {isListening ? (
          <MicOff size={13} aria-hidden="true" />
        ) : (
          <Mic size={13} aria-hidden="true" />
        )}
      </button>

      <button
        type="submit"
        data-testid="side-portal-wave-apply"
        disabled={isStreaming || !instruction.trim()}
        style={{
          padding: '5px 12px',
          borderRadius: '999px',
          border: 0,
          background: 'var(--ml-color-text-primary)',
          color: 'var(--ml-color-bg-elevated)',
          fontSize: '11px',
          fontWeight: 700,
          cursor: isStreaming || !instruction.trim() ? 'default' : 'pointer',
          opacity: isStreaming || !instruction.trim() ? 0.45 : 1,
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}
      >
        Apply
      </button>
    </form>
  );
}
