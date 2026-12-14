/**
 * In-window editable composer fields (To, Recipients, Subject, Body/Brief, and
 * Verified Citations strip) for SidePortalLiveDraftView. No em dashes.
 */
import React from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { sidePortalStyles } from './sidePortalStyles';
import type { SidePortalLiveDraftPayload, SidePortalLiveDraftRecipient } from './sidePortalTypes';
import type { SidePortalToneAdjustment } from './useSidePortalLiveStream';

export function SidePortalLiveDraftStreamControls({
  isStreaming,
  stepLabel,
  statusNote,
  onRedraft,
}: {
  isStreaming: boolean;
  stepLabel: string | null;
  statusNote: string | null;
  onRedraft: (tone?: SidePortalToneAdjustment) => void;
}) {
  return (
    <>
      {isStreaming ? (
        <div role="status" data-testid="side-portal-stream-status" style={streamStatusStyle}>
          <Sparkles size={14} aria-hidden="true" style={{ color: 'var(--ml-color-accent-gold)' }} />
          <span>{stepLabel || 'Phil is writing...'}</span>
        </div>
      ) : statusNote ? (
        <div role="status" data-testid="side-portal-fallback-status" style={fallbackStatusStyle}>
          {statusNote}
        </div>
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'nowrap', alignItems: 'center', gap: '6px' }}>
        <button
          type="button"
          data-testid="side-portal-redraft-btn"
          disabled={isStreaming}
          onClick={() => onRedraft()}
          style={{
            ...liveDraftChipBtnStyle,
            fontWeight: 700,
            whiteSpace: 'nowrap',
            opacity: isStreaming ? 0.65 : 1,
          }}
        >
          <RefreshCw size={12} aria-hidden="true" />
          <span>Re-draft</span>
        </button>
      </div>
    </>
  );
}

export interface SidePortalLiveDraftEditorFieldsProps {
  mode: SidePortalLiveDraftPayload['kind'];
  to: string;
  subject: string;
  body: string;
  bodyLabel?: string;
  isStreaming: boolean;
  audienceLabel?: string;
  recipients: ReadonlyArray<SidePortalLiveDraftRecipient>;
  citations: readonly string[];
  onToChange: (next: string) => void;
  onSubjectChange: (next: string) => void;
  onBodyChange: (next: string) => void;
}

export function SidePortalLiveDraftEditorFields({
  mode,
  to,
  subject,
  body,
  bodyLabel,
  isStreaming,
  audienceLabel,
  recipients,
  citations,
  onToChange,
  onSubjectChange,
  onBodyChange,
}: SidePortalLiveDraftEditorFieldsProps) {
  const effectiveBodyLabel =
    bodyLabel && bodyLabel.trim().length > 0
      ? bodyLabel.trim()
      : mode === 'donor_brief'
        ? 'Pre-Call Brief'
        : 'Body';

  return (
    <div
      style={{
        ...sidePortalStyles.wellBox,
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      {mode === 'stewardship_note' ? (
        <label style={liveDraftFieldLabelStyle}>
          <span>To</span>
          <input
            type="email"
            aria-label="To"
            value={to}
            placeholder="donor@organization.org"
            onChange={(e) => onToChange(e.target.value)}
            style={liveDraftInputStyle}
          />
        </label>
      ) : null}

      {mode === 'segment_mailer' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12px', fontWeight: 700 }}>
              Recipients ({recipients.length})
            </span>
            <span style={liveDraftCitationPillStyle}>
              {audienceLabel ||
                (recipients[0] ? `Sample: ${recipients[0].name}` : 'Selected Segment')}
            </span>
          </div>
          {recipients.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
              {recipients.slice(0, 4).map((rec) => (
                <span key={`${rec.email}-${rec.name}`} style={liveDraftCitationPillStyle}>
                  {rec.name} ({rec.email})
                </span>
              ))}
              {recipients.length > 4 ? (
                <span style={liveDraftCitationPillStyle}>+{recipients.length - 4} more</span>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {mode !== 'donor_brief' ? (
        <label style={liveDraftFieldLabelStyle}>
          <span>Subject</span>
          <input
            type="text"
            aria-label="Subject"
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
            style={liveDraftInputStyle}
          />
        </label>
      ) : null}

      <label style={liveDraftFieldLabelStyle}>
        <span>{effectiveBodyLabel}</span>
        <textarea
          rows={8}
          aria-label={effectiveBodyLabel}
          value={body}
          placeholder={isStreaming ? 'Phil is drafting from verified records...' : ''}
          onChange={(e) => onBodyChange(e.target.value)}
          style={liveDraftTextareaStyle}
        />
      </label>

      {citations.length > 0 ? (
        <div
          data-testid="side-portal-citations-strip"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}
        >
          <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--ml-color-text-muted)' }}>
            Verified citations:
          </span>
          {citations.map((cite) => (
            <span key={cite} style={liveDraftCitationPillStyle}>
              {cite}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export const liveDraftEyebrowStyle: React.CSSProperties = {
  fontSize: '10.5px',
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: 'var(--ml-color-text-muted)',
};

export const liveDraftTitleStyle: React.CSSProperties = {
  margin: '4px 0 0',
  fontFamily: 'Fraunces, Georgia, serif',
  fontSize: '18px',
  fontWeight: 600,
};

export const liveDraftChipBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '5px',
  minHeight: '30px',
  padding: '4px 10px',
  borderRadius: '999px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-surface)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '11.5px',
  fontWeight: 600,
  cursor: 'pointer',
};

const liveDraftFieldLabelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  fontSize: '12px',
  fontWeight: 700,
};

const liveDraftInputStyle: React.CSSProperties = {
  height: '34px',
  padding: '0 10px',
  borderRadius: '8px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-elevated)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '12px',
};

const liveDraftTextareaStyle: React.CSSProperties = {
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-elevated)',
  color: 'var(--ml-color-text-primary)',
  fontFamily: '"Manrope", sans-serif',
  fontSize: '12.5px',
  lineHeight: 1.5,
  resize: 'vertical',
};

const liveDraftCitationPillStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '2px 8px',
  borderRadius: '999px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-bg-surface)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '11px',
  fontWeight: 600,
};

const streamStatusStyle: React.CSSProperties = {
  ...sidePortalStyles.wellBox,
  border: '1px solid var(--ml-color-accent-gold)',
  display: 'flex',
  alignItems: 'center',
  gap: '8px',
  fontSize: '12px',
  fontWeight: 700,
};

const fallbackStatusStyle: React.CSSProperties = {
  ...sidePortalStyles.wellBox,
  fontSize: '11.5px',
  color: 'var(--ml-color-text-muted)',
};
