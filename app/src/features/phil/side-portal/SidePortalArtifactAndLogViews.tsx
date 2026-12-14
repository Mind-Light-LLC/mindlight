import React from 'react';
import { sidePortalStyles } from './sidePortalStyles';
import type { SidePortalArtifactItem, SidePortalRunLogEntry } from './sidePortalTypes';

export interface SidePortalArtifactDetailViewProps {
  artifact: SidePortalArtifactItem | null;
  onOpenUrl: (url: string) => void;
}

export function SidePortalArtifactDetailView({
  artifact,
  onOpenUrl,
}: SidePortalArtifactDetailViewProps) {
  if (!artifact) {
    return (
      <div
        data-testid="side-portal-artifact-view"
        style={{ padding: '16px', fontSize: '12.5px', color: 'var(--ml-color-text-muted)' }}
      >
        Select an artifact from the Portal Launcher to inspect its full contents and provenance.
      </div>
    );
  }

  return (
    <div
      data-testid="side-portal-artifact-view"
      style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}
    >
      <div>
        <span style={eyebrowStyle}>{artifact.domainLabel} Artifact · Received from Phil</span>
        <h3
          style={{
            margin: '4px 0 0',
            fontFamily: 'Fraunces, Georgia, serif',
            fontSize: '18px',
            fontWeight: 600,
          }}
        >
          {artifact.title}
        </h3>
        <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)', marginTop: '4px' }}>
          Thread: {artifact.conversationTitle}
        </div>
      </div>

      <div
        style={{
          ...sidePortalStyles.sectionCard,
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ fontSize: '12px', fontWeight: 700 }}>Provenance &amp; Grounding</div>
        {artifact.citations.length > 0 ? (
          <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
            Cited sources: {artifact.citations.join(' · ')}
          </div>
        ) : (
          <div style={{ fontSize: '12px', color: 'var(--ml-color-text-muted)' }}>
            Grounded in conversation context ({artifact.conversationTitle}).
          </div>
        )}
      </div>

      {artifact.externalUrl ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            type="button"
            onClick={() => onOpenUrl(artifact.externalUrl!)}
            style={{
              ...sidePortalStyles.sectionCard,
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              textAlign: 'center',
            }}
          >
            Open Source Page in New Tab
          </button>
        </div>
      ) : null}
    </div>
  );
}

export interface SidePortalRunLogViewProps {
  logs: readonly SidePortalRunLogEntry[];
}

export function SidePortalRunLogView({ logs }: SidePortalRunLogViewProps) {
  return (
    <div
      data-testid="side-portal-run-log-view"
      style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px' }}
    >
      <div>
        <span style={eyebrowStyle}>Execution &amp; Citation Trace</span>
        <h3 style={{ margin: '4px 0 0', fontSize: '15px', fontWeight: 700 }}>
          Phil Run &amp; Verification Log
        </h3>
      </div>

      {logs.length === 0 ? (
        <div
          style={{
            ...sidePortalStyles.wellBox,
            fontSize: '12px',
            color: 'var(--ml-color-text-muted)',
          }}
        >
          Confirmed empty: step traces and verified citation counts appear here as Phil runs turns.
        </div>
      ) : (
        logs.map((entry) => (
          <div
            key={entry.id}
            style={{
              ...sidePortalStyles.sectionCard,
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              fontSize: '11.5px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
              <span>{entry.conversationTitle}</span>
              <span>{entry.citationCount} cited</span>
            </div>
            <div style={{ color: 'var(--ml-color-text-muted)' }}>{entry.summary}</div>
            {entry.steps.map((step, idx) => (
              <div key={`${entry.id}-s-${idx}`} style={{ paddingLeft: '8px' }}>
                [{idx + 1}] {step}
              </div>
            ))}
          </div>
        ))
      )}
    </div>
  );
}

const eyebrowStyle: React.CSSProperties = {
  fontSize: '10.5px',
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--ml-color-text-muted)',
};
