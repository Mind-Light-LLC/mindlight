import React, { useState } from 'react';
import shellStyles from './landingShell.module.css';
import type { CitationWorkspaceRoom, IntegrationMeta } from './integrationsDataA';

export const WORKSPACE_CITATION_COLORS: Record<
  CitationWorkspaceRoom,
  { accent: string; softBg: string; border: string; ink: string }
> = {
  home: {
    accent: '#c59b27',
    softBg: 'rgba(197, 155, 39, 0.16)',
    border: 'rgba(197, 155, 39, 0.48)',
    ink: '#6b500e',
  },
  finances: {
    accent: '#16a34a',
    softBg: 'rgba(34, 197, 94, 0.15)',
    border: 'rgba(22, 163, 74, 0.45)',
    ink: '#14532d',
  },
  grants: {
    accent: '#9333ea',
    softBg: 'rgba(155, 89, 182, 0.16)',
    border: 'rgba(147, 51, 234, 0.45)',
    ink: '#581c87',
  },
  donors: {
    accent: '#db2777',
    softBg: 'rgba(219, 39, 119, 0.14)',
    border: 'rgba(219, 39, 119, 0.45)',
    ink: '#831843',
  },
  programs: {
    accent: '#0d9488',
    softBg: 'rgba(13, 148, 136, 0.15)',
    border: 'rgba(13, 148, 136, 0.45)',
    ink: '#134e4a',
  },
  events: {
    accent: '#ea580c',
    softBg: 'rgba(244, 112, 58, 0.15)',
    border: 'rgba(234, 88, 12, 0.45)',
    ink: '#7c2d12',
  },
  compliance: {
    accent: '#0f766e',
    softBg: 'rgba(15, 118, 110, 0.15)',
    border: 'rgba(15, 118, 110, 0.45)',
    ink: '#115e59',
  },
};

export function IntegrationProvenanceFooter({ active }: { active: IntegrationMeta }): JSX.Element {
  const [highlightedProv, setHighlightedProv] = useState<number | null>(null);

  return (
    <div
      style={{
        marginTop: 22,
        paddingTop: 20,
        borderTop: '1px solid rgba(24, 24, 27, 0.09)',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: 20,
        alignItems: 'center',
      }}
    >
      <div>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: '#71717a', marginBottom: 6 }}>
          How Phil cites {active.title} in an answer
        </div>
        <div
          className={shellStyles.mlSerif}
          style={{ fontSize: 16.5, lineHeight: 1.55, color: '#18181b' }}
        >
          &ldquo;
          {active.quoteParts.map((part, idx) => {
            if (typeof part === 'string') return <span key={idx}>{part}</span>;
            const card = active.provCards[part.pill - 1];
            const palette = WORKSPACE_CITATION_COLORS[card.room];
            const isHi = highlightedProv === part.pill;
            return (
              <button
                key={idx}
                type="button"
                data-room={card.room}
                onMouseEnter={() => setHighlightedProv(part.pill)}
                onMouseLeave={() => setHighlightedProv(null)}
                onFocus={() => setHighlightedProv(part.pill)}
                onBlur={() => setHighlightedProv(null)}
                onClick={() => setHighlightedProv(part.pill)}
                style={{
                  padding: '2px 8px',
                  margin: '0 2px',
                  borderRadius: 6,
                  border: `1px solid ${isHi ? palette.border : 'rgba(24, 24, 27, 0.14)'}`,
                  background: isHi ? palette.softBg : 'rgba(24, 24, 27, 0.06)',
                  color: isHi ? palette.ink : '#09090b',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'background 160ms ease, border-color 160ms ease, color 160ms ease',
                }}
              >
                {part.label}
              </button>
            );
          })}
          &rdquo;
        </div>
      </div>

      <div>
        {active.provCards.map((pc, idx) => {
          const isHi = highlightedProv === idx + 1;
          const palette = WORKSPACE_CITATION_COLORS[pc.room];
          return (
            <div
              key={pc.label}
              tabIndex={0}
              data-room={pc.room}
              onMouseEnter={() => setHighlightedProv(idx + 1)}
              onMouseLeave={() => setHighlightedProv(null)}
              onFocus={() => setHighlightedProv(idx + 1)}
              onBlur={() => setHighlightedProv(null)}
              style={{
                padding: '8px 10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                fontSize: 12.5,
                borderTop: idx > 0 ? '1px solid rgba(24, 24, 27, 0.08)' : 'none',
                background: isHi ? palette.softBg : 'transparent',
                boxShadow: isHi ? `inset 3px 0 0 ${palette.accent}` : 'none',
                transform: isHi ? 'translateX(4px)' : 'none',
                transition: 'transform 160ms ease, background 160ms ease, box-shadow 160ms ease',
                borderRadius: 6,
                cursor: 'default',
                outlineOffset: 2,
              }}
            >
              <span style={{ fontWeight: isHi ? 600 : 500, color: isHi ? palette.ink : '#27272a' }}>
                {pc.label}
              </span>
              <span
                className={shellStyles.mlMono}
                style={{ fontWeight: 600, color: isHi ? palette.ink : '#09090b' }}
              >
                {pc.val}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
