import { neutralGlass } from '@styles/accentGlass';
import { Mic } from 'lucide-react';
import { VOICE_COMMAND_CHORD_LABEL } from '../constants/philVoice';

/**
 * Minimal floating affordance shown while a Phil voice command is capturing.
 * Fixed bottom-center so it stays visible regardless of composer focus. Mind
 * Light light-mode tokens (gold accent on paper). Static by design (no motion
 * default), and announced to assistive tech via `role="status"`.
 */
export function PhilVoiceCommandIndicator({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        left: '50%',
        bottom: 28,
        transform: 'translateX(-50%)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 16px',
        borderRadius: 999,
        background: String(neutralGlass().background),
        color: 'var(--ml-color-text-primary, #111827)',
        border: '1px solid rgba(212, 175, 55, 0.55)',
        boxShadow: '0 8px 24px rgba(17, 24, 39, 0.16)',
        fontFamily: 'Manrope, system-ui, sans-serif',
        fontSize: 14,
        fontWeight: 600,
      }}
    >
      <Mic size={16} color="#D4AF37" aria-hidden />
      <span>Listening</span>
      <span
        style={{
          fontWeight: 500,
          color: 'var(--ml-color-text-primary, #6b7280)',
        }}
      >
        {VOICE_COMMAND_CHORD_LABEL} to send
      </span>
    </div>
  );
}
