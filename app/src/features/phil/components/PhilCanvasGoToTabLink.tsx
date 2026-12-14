import React from 'react';
import { dispatchDashboardTabNavigation } from '../runtime/philUiActionBus';

export const PhilCanvasGoToTabLink = ({ modeKey, label }: { modeKey: string; label: string }) => (
  <button
    type="button"
    onClick={() => dispatchDashboardTabNavigation(modeKey, label)}
    style={{
      marginTop: '0.35rem',
      alignSelf: 'flex-start',
      fontSize: '0.72rem',
      fontWeight: 800,
      color: 'var(--ml-color-text-primary, #8B6C2F)',
      background: 'transparent',
      border: 'none',
      cursor: 'pointer',
      textDecoration: 'underline',
      padding: 0,
    }}
  >
    {label}
  </button>
);
