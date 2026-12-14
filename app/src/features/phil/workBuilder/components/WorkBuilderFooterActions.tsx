import { brand } from '@styles/palette';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import React from 'react';
import type { PhilWorkBuilderSubmitState } from '../types';

type WorkBuilderFooterActionsProps = {
  submitState: PhilWorkBuilderSubmitState;
  canSubmit: boolean;
  onCancel: () => void;
  onSubmit: () => void;
};

export function WorkBuilderFooterActions({
  submitState,
  canSubmit,
  onCancel,
  onSubmit,
}: WorkBuilderFooterActionsProps) {
  const busy = submitState === 'submitting';
  return (
    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
      <button
        type="button"
        onClick={onCancel}
        disabled={busy}
        style={{
          padding: '0.65rem 0.9rem',
          borderRadius: 10,
          border: '1px solid rgba(15,23,42,0.12)',
          background: String(neutralGlass().background),
          cursor: busy ? 'wait' : 'pointer',
          fontWeight: 800,
        }}
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onSubmit}
        disabled={!canSubmit || busy}
        style={{
          padding: '0.65rem 1rem',
          borderRadius: 10,
          border: 'none',
          background: String(accentGlass(brand.gold).background),
          color: '#fff',
          cursor: canSubmit && !busy ? 'pointer' : 'not-allowed',
          fontWeight: 900,
        }}
      >
        {busy ? 'Queueing…' : 'Queue for approval'}
      </button>
    </div>
  );
}
