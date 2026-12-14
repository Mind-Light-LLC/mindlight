import { AudioLines, Mic } from 'lucide-react';
import type { CSSProperties } from 'react';

export interface VoiceMicButtonProps {
  isListening: boolean;
  onClick: () => void;
  disabled?: boolean;
  /** Accessible label. Defaults adapt to the listening state. */
  label?: string;
  title?: string;
  /** Square button edge in px. */
  size?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * Accessible mic toggle for dictation surfaces (forms, map search, composers).
 *
 * A real <button> with an accessible label and an aria-pressed listening state.
 * No animation by default, so there is nothing to gate behind
 * prefers-reduced-motion; surfaces that want a pulse can add it via `className`.
 */
export const VoiceMicButton = ({
  isListening,
  onClick,
  disabled = false,
  label,
  title,
  size = 32,
  className,
  style,
}: VoiceMicButtonProps) => {
  const accessibleLabel = label ?? (isListening ? 'Stop dictation' : 'Start voice dictation');
  const Icon = isListening ? AudioLines : Mic;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={isListening}
      aria-label={accessibleLabel}
      title={title ?? accessibleLabel}
      data-listening={isListening ? 'true' : 'false'}
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: '9999px',
        border: '1px solid rgba(255,255,255,0.18)',
        background: isListening ? 'rgba(212,175,55,0.22)' : 'rgba(255,255,255,0.06)',
        color: isListening ? '#d4af37' : 'rgba(255,255,255,0.8)',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        transition: 'background 160ms ease, color 160ms ease',
        ...style,
      }}
    >
      <Icon size={Math.round(size * 0.55)} aria-hidden="true" />
    </button>
  );
};
