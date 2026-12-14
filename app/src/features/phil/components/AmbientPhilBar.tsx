import React, { useState, type CSSProperties, type FormEvent } from 'react';
import { ArrowUp, Sparkles } from 'lucide-react';

/**
 * Ambient Phil command bar.
 *
 * Lives in the persistent workspace top bar so Phil is reachable from the top of
 * every tab (Stage 3b of docs/engineering/_archive/SPINE_WORKSPACE_INTEGRATION_PLAN.md).
 *
 * On submit it dispatches the existing `open-phil` event. DashboardFrame already
 * listens for it (persists the handoff, then switches to the Phil tab) and the
 * Phil view consumes the detail (seeds the input and sends it). This is the same
 * proven cross-tab path the financial quick prompts use, so the bar adds no new
 * routing of its own.
 */

const PHIL_GOLD = '#D4AF37';

const formStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  maxWidth: '34rem',
  margin: '0 auto',
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  padding: '0.34rem 0.34rem 0.34rem 0.8rem',
  borderRadius: '999px',
  border: '1px solid var(--ml-color-border-subtle, rgba(15, 23, 42, 0.1))',
  background: 'var(--ml-color-bg-surface, #ffffff)',
  boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
  boxSizing: 'border-box',
};

const inputStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  border: 0,
  outline: 0,
  background: 'transparent',
  fontSize: '0.9rem',
  fontWeight: 600,
  color: 'var(--ml-color-text-primary, #111827)',
};

const buttonStyle = (enabled: boolean): CSSProperties => ({
  flexShrink: 0,
  width: '1.95rem',
  height: '1.95rem',
  display: 'grid',
  placeItems: 'center',
  border: 0,
  borderRadius: '999px',
  cursor: enabled ? 'pointer' : 'default',
  background: enabled ? PHIL_GOLD : 'var(--ml-color-bg-muted, rgba(15, 23, 42, 0.06))',
  color: enabled ? 'var(--ml-color-text-muted, #1a1407)' : 'var(--ml-color-text-muted, #94a3b8)',
  transition: 'background 120ms ease, color 120ms ease',
});

export const AmbientPhilBar = () => {
  const [value, setValue] = useState('');
  const trimmed = value.trim();
  const canSend = trimmed.length > 0;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSend) return;
    window.dispatchEvent(
      new CustomEvent('open-phil', {
        detail: { prompt: trimmed, submitImmediately: true },
      }),
    );
    setValue('');
  };

  return (
    <form onSubmit={handleSubmit} role="search" aria-label="Ask Phil" style={formStyle}>
      <Sparkles size={15} color={PHIL_GOLD} aria-hidden="true" style={{ flexShrink: 0 }} />
      <input
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Ask Phil..."
        aria-label="Ask Phil"
        style={inputStyle}
      />
      <button
        type="submit"
        aria-label="Send to Phil"
        disabled={!canSend}
        style={buttonStyle(canSend)}
      >
        <ArrowUp size={16} aria-hidden="true" />
      </button>
    </form>
  );
};
