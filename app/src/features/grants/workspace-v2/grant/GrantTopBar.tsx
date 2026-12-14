import React from 'react';
import { GRANT_WORKSPACE_TOKENS as T, GRANT_TYPE } from '../grantWorkspaceTokens';

export interface GrantTopBarProps {
  title: string;
  activeStageLabel: string;
  deadlinePill: string | null;
  statusLabel: string | null;
  onBack: () => void;
}

export const GrantTopBar: React.FC<GrantTopBarProps> = ({
  title,
  activeStageLabel,
  deadlinePill,
  statusLabel,
  onBack,
}) => (
  <header
    style={{
      height: 52,
      flexShrink: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
      padding: '0 20px',
      background: T.card,
      borderBottom: `1px solid ${T.borderSubtle}`,
    }}
  >
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        minWidth: 0,
        fontSize: 12.5,
        color: T.muted,
      }}
    >
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to portfolio"
        style={{
          background: 'transparent',
          color: T.muted,
          border: 'none',
          padding: 0,
          fontSize: 12.5,
          fontWeight: 600,
          cursor: 'pointer',
          fontFamily: T.font,
          flexShrink: 0,
        }}
      >
        Overview
      </button>
      <span aria-hidden="true">/</span>
      <h2
        style={{
          fontSize: 12.5,
          fontWeight: 700,
          color: T.ink,
          fontFamily: T.font,
          margin: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
      >
        {title}
      </h2>
      <span aria-hidden="true">/</span>
      <span style={{ color: T.ink, fontWeight: 600, flexShrink: 0 }}>{activeStageLabel}</span>
    </div>

    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
      {deadlinePill && (
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            height: 26,
            padding: '0 10px',
            borderRadius: 999,
            fontSize: 11.5,
            fontWeight: 600,
            background: T.bgSurface,
            color: T.muted,
            whiteSpace: 'nowrap',
          }}
        >
          {deadlinePill}
        </span>
      )}
      {statusLabel && (
        <span
          style={{
            ...GRANT_TYPE.meta,
            display: 'inline-flex',
            alignItems: 'center',
            height: 26,
            color: T.gold,
            background: T.goldSoft,
            borderRadius: 999,
            padding: '0 10px',
            fontWeight: 600,
            whiteSpace: 'nowrap',
          }}
        >
          {statusLabel}
        </span>
      )}
    </div>
  </header>
);
