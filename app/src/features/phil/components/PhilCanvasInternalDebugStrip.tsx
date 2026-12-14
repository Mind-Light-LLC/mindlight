import { neutralGlass } from '@styles/accentGlass';
import React, { useState } from 'react';
import type { PhilLastTurnArtifactSummary } from '../utils/philCanvasDerived';

type PhilCanvasInternalDebugStripProps = {
  summary: PhilLastTurnArtifactSummary | null;
  assistantRuntime?: unknown;
};

export function PhilCanvasInternalDebugStrip({
  summary,
  assistantRuntime,
}: PhilCanvasInternalDebugStripProps) {
  const [showLam, setShowLam] = useState(false);

  if (!summary) return null;

  const lamRaw =
    assistantRuntime && typeof assistantRuntime === 'object'
      ? (assistantRuntime as Record<string, unknown>).lamClientValidation
      : null;
  const lamJson =
    lamRaw !== undefined && lamRaw !== null ? JSON.stringify(lamRaw).slice(0, 1200) : '';

  const flags = [
    `taskActions=${summary.taskActionCount}`,
    summary.hasLamExecution ? 'lam=y' : 'lam=n',
    summary.hasCampaignDraft ? 'campaign=y' : '',
    summary.hasActiveEntities ? 'entities=y' : '',
    summary.hasIntake ? 'intake=y' : '',
    summary.hasWorkBuilder ? 'wb=y' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      style={{
        marginTop: '0.35rem',
        padding: '0.45rem 0.55rem',
        borderRadius: 10,
        border: '1px dashed rgba(100, 116, 139, 0.45)',
        background: String(neutralGlass().background),
        fontSize: '0.68rem',
        color: 'var(--ml-color-text-primary, #475569)',
        lineHeight: 1.35,
      }}
      data-testid="phil-canvas-internal-debug-strip"
    >
      <div style={{ fontWeight: 700, marginBottom: '0.2rem' }}>Staff · last assistant turn</div>
      <div>{flags}</div>
      {lamJson ? (
        <div style={{ marginTop: '0.35rem' }}>
          <button
            type="button"
            onClick={() => setShowLam((v) => !v)}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              padding: 0,
              fontSize: '0.68rem',
              fontWeight: 600,
              color: '#2563eb',
              textDecoration: 'underline',
            }}
          >
            {showLam ? 'Hide' : 'Show'} lamClientValidation (truncated)
          </button>
          {showLam ? (
            <pre
              style={{
                margin: '0.35rem 0 0',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                fontSize: '0.62rem',
              }}
            >
              {lamJson}
            </pre>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
