import React from 'react';
import { GRANT_WORKSPACE_TOKENS } from '../../workspace-v2/grantWorkspaceTokens';

export interface CitationChipProps {
  label: string;
  snippet: string;
  sourceIcon?: React.ReactNode;
}

/**
 * CitationChip — inline source attribution chip shown below Phil-drafted content.
 * Displays a source icon (optional), the source label, and reveals the snippet
 * as a browser tooltip via `title`.
 */
export function CitationChip({ label, snippet, sourceIcon }: CitationChipProps) {
  return (
    <span
      data-testid="citation-chip"
      title={snippet}
      aria-label={`Source: ${label}. ${snippet}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 8px',
        borderRadius: 12,
        background: GRANT_WORKSPACE_TOKENS.goldSoft,
        border: `1px solid ${GRANT_WORKSPACE_TOKENS.borderSubtle}`,
        fontSize: 11,
        fontFamily: GRANT_WORKSPACE_TOKENS.font,
        color: GRANT_WORKSPACE_TOKENS.gold,
        cursor: 'default',
        maxWidth: 200,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
      }}
    >
      {sourceIcon && (
        <span style={{ flexShrink: 0, display: 'flex', alignItems: 'center' }}>{sourceIcon}</span>
      )}
      <span
        data-testid="citation-chip-label"
        style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
      >
        {label}
      </span>
    </span>
  );
}
