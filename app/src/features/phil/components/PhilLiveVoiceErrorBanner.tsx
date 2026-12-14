import { neutralGlass } from '@styles/accentGlass';

type PhilInlineAlertAction = { label: string; onClick: () => void };

/**
 * Slim inline alert above the composer. Used when Phil's live-voice session
 * errors, and when a conversation save failed twice (with a Retry action).
 */
export function PhilLiveVoiceErrorBanner({
  message,
  action,
}: {
  message: string;
  action?: PhilInlineAlertAction;
}) {
  return (
    <div
      role="alert"
      style={{
        marginBottom: '0.5rem',
        padding: '0.55rem 0.75rem',
        borderRadius: '12px',
        border: '1px solid rgba(185, 28, 28, 0.35)',
        background: String(neutralGlass().background),
        fontSize: '0.76rem',
        fontWeight: 600,
        color: 'var(--ml-color-danger-ink, #7f1d1d)',
        display: 'flex',
        gap: '0.5rem',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <span>{message}</span>
      {action ? (
        <button
          type="button"
          onClick={action.onClick}
          style={{
            flexShrink: 0,
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            fontSize: '0.72rem',
            fontWeight: 800,
            color: 'inherit',
            padding: '0.1rem 0.25rem',
            textDecoration: 'underline',
          }}
        >
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
