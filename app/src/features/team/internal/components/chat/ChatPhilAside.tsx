import React from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { radius, shadows } from '@styles/tokens';

const cardStyle: React.CSSProperties = {
  padding: '0.75rem',
  borderRadius: radius.md,
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-elevated)',
};

const headStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.35rem',
  fontSize: '0.8rem',
  fontWeight: 700,
  color: 'var(--ml-color-text-primary)',
};

const copyStyle: React.CSSProperties = {
  margin: '0.35rem 0 0',
  fontSize: '0.74rem',
  lineHeight: 1.45,
  color: 'var(--ml-color-text-muted)',
};

/** On-demand popover card explaining room encryption and how to bring a message to Phil. */
export function ChatPhilAside(): JSX.Element {
  return (
    <aside
      aria-label="Bring to Phil"
      data-testid="team-chat-phil-aside"
      style={{
        width: 'min(300px, calc(100vw - 32px))',
        padding: '0.9rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        borderRadius: radius.lg,
        border: '1px solid var(--ml-color-border-strong)',
        background: 'var(--ml-color-surface-card)',
        boxShadow: shadows.xl,
        color: 'var(--ml-color-text-primary)',
        maxHeight: 'min(70vh, 420px)',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          fontSize: '0.68rem',
          fontWeight: 800,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: 'var(--ml-color-text-muted)',
        }}
      >
        This room and Phil
      </div>
      <div style={cardStyle}>
        <div style={headStyle}>
          <Lock size={13} aria-hidden /> Encrypted at rest
        </div>
        <p style={copyStyle}>
          Messages are stored encrypted, so the database does not show their text. The key is made
          from your organization id, which is not a secret, so Mind Light can read them. This is not
          end-to-end encryption. Phil does not read this room unless you mention @Phil or bring a
          message to him.
        </p>
      </div>
      <div style={cardStyle}>
        <div style={headStyle}>
          <Sparkles size={13} aria-hidden /> Bring a message to Phil
        </div>
        <p style={copyStyle}>
          Use Ask Phil on any message to hand that single message to Phil in a thread, or type @Phil
          in the compose bar to ask in this room.
        </p>
      </div>
    </aside>
  );
}
