/** Grace-window toast with a live countdown and a one-click Undo. */
import React, { useEffect, useState } from 'react';

export interface PhilUndoToastBarProps {
  summary: string;
  undoWindowSeconds?: number;
  onUndo: () => void;
  onDismiss: () => void;
}

const BAR: React.CSSProperties = {
  position: 'sticky',
  bottom: 20,
  width: 'fit-content',
  marginInline: 'auto',
  display: 'flex',
  alignItems: 'center',
  gap: '0.75rem',
  padding: '0.6rem 0.9rem',
  background: 'var(--scene-surface-card, var(--ml-elev-3))',
  color: 'var(--scene-ink, var(--ml-color-text-primary))',
  border: '1px solid var(--scene-border, var(--ml-color-border-subtle))',
  borderRadius: 12,
  fontSize: '0.85rem',
  zIndex: 1,
};
const BTN: React.CSSProperties = {
  border: '1px solid var(--scene-border, var(--ml-color-border-subtle))',
  borderRadius: 8,
  padding: '0.3rem 0.7rem',
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
  fontWeight: 600,
};

export const PhilUndoToastBar: React.FC<PhilUndoToastBarProps> = (props) => {
  const { summary, undoWindowSeconds = 30, onUndo, onDismiss } = props;
  const [remaining, setRemaining] = useState(undoWindowSeconds);

  useEffect(() => {
    setRemaining(undoWindowSeconds);
    const timer = setInterval(() => {
      setRemaining((r) => (r > 0 ? r - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [undoWindowSeconds]);

  useEffect(() => {
    if (remaining === 0) onDismiss();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dismiss fires only when the countdown reaches zero, not when the callback identity changes
  }, [remaining]);

  return (
    <div role="status" aria-live="polite" style={BAR} data-testid="phil-undo-toast">
      <span>{summary}</span>
      <span data-testid="phil-undo-countdown" style={{ opacity: 0.75 }}>
        {remaining}s
      </span>
      <button type="button" style={BTN} onClick={onUndo}>
        Undo
      </button>
      <button type="button" style={BTN} onClick={onDismiss} aria-label="Dismiss">
        Dismiss
      </button>
    </div>
  );
};
