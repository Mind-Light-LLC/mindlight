import React from 'react';
import { Check, FileText, Sparkles, X } from 'lucide-react';
import { resolveReportSpec } from './embeddedPhilReportData';
import type { AudienceRoleKey } from './positionPersonasData';
import type { CommunityRoomSpec } from './workspaceGridTypes';

export interface EmbeddedPhilReportPanelProps {
  stakeholderRole: AudienceRoleKey;
  room: CommunityRoomSpec;
  prompt: string;
  answer: string;
  citations: readonly string[];
  reportExported: boolean;
  quickReplies: ReadonlyArray<{ id: string; prompt: string }>;
  activePrompt: string;
  onSelectQuickReply: (prompt: string) => void;
  onExportReport: () => void;
  onClose: () => void;
}

const MAX_QUICK_REPLIES = 2;

export function EmbeddedPhilReportPanel({
  stakeholderRole,
  room,
  prompt,
  answer,
  citations,
  reportExported,
  quickReplies,
  activePrompt,
  onSelectQuickReply,
  onExportReport,
  onClose,
}: EmbeddedPhilReportPanelProps): React.ReactElement {
  const report = resolveReportSpec(stakeholderRole, room);

  return (
    <div
      role="dialog"
      aria-label="Phil chat and live report generator"
      data-testid="embedded-phil-report-panel"
      style={{
        position: 'absolute',
        left: 16,
        right: 16,
        bottom: 70,
        zIndex: 88,
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1.05fr) minmax(0, 0.95fr)',
        gap: 12,
        padding: 14,
        borderRadius: 16,
        background: '#fffdf9',
        border: '1px solid rgba(182, 166, 138, 0.55)',
        boxShadow: '0 22px 48px rgba(18, 14, 8, 0.22)',
        color: '#161411',
      }}
    >
      {/* Left pane: Phil chat conversation */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <span
              style={{
                width: 22,
                height: 22,
                borderRadius: 999,
                background: '#161411',
                color: '#f5d47a',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={12} aria-hidden="true" />
            </span>
            <strong style={{ fontSize: 12.5 }}>Phil</strong>
            <span style={{ fontSize: 11, color: '#6b6358' }}>· Cited from live workspace</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss Phil reply"
            onClick={onClose}
            style={{
              border: 0,
              background: 'transparent',
              cursor: 'pointer',
              color: '#52525b',
              padding: 2,
            }}
          >
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        <div
          style={{
            alignSelf: 'flex-end',
            maxWidth: '90%',
            padding: '8px 11px',
            borderRadius: '12px 12px 3px 12px',
            background: '#161411',
            color: '#fffdf9',
            fontSize: 11.5,
            lineHeight: 1.4,
          }}
        >
          {prompt}
        </div>

        <div
          style={{
            padding: '10px 12px',
            borderRadius: 12,
            background: '#faf6ee',
            border: '1px solid #e9e1d2',
            fontSize: 11.5,
            lineHeight: 1.48,
            color: '#292524',
          }}
        >
          <p style={{ margin: 0 }}>{answer}</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
            {citations.map((c) => (
              <span
                key={c}
                style={{
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: '#ffffff',
                  border: '1px solid #dfd5c3',
                  fontSize: 10,
                  fontWeight: 700,
                  color: '#575046',
                }}
              >
                {c}
              </span>
            ))}
          </div>
        </div>

        {quickReplies.length > 0 ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {quickReplies.slice(0, MAX_QUICK_REPLIES).map((qr) => (
              <button
                key={qr.id}
                type="button"
                onClick={() => onSelectQuickReply(qr.prompt)}
                style={{
                  padding: '4px 9px',
                  borderRadius: 999,
                  border: '1px solid rgba(24, 24, 27, 0.14)',
                  background: activePrompt === qr.prompt ? '#161411' : '#ffffff',
                  color: activePrompt === qr.prompt ? '#fffdf9' : '#161411',
                  fontSize: 10.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {qr.prompt}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Right pane: Live side report generator */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: 10,
          padding: 12,
          borderRadius: 12,
          background: '#faf6ee',
          border: '1px solid #e5dccb',
          minWidth: 0,
        }}
      >
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <FileText size={14} color="#8f6b21" aria-hidden="true" />
              <strong
                style={{
                  fontSize: 12,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {report.title}
              </strong>
            </div>
            <span
              style={{
                padding: '2px 7px',
                borderRadius: 999,
                fontSize: 10,
                fontWeight: 700,
                background: reportExported ? '#dcfce7' : 'rgba(180, 83, 9, 0.12)',
                color: reportExported ? '#15803d' : '#92400e',
                flexShrink: 0,
              }}
            >
              {reportExported ? 'Ready · Cited' : 'Live draft'}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 6,
              marginBottom: 9,
            }}
          >
            {report.metrics.map((m) => (
              <div
                key={m.label}
                style={{
                  padding: '6px 7px',
                  borderRadius: 8,
                  background: '#ffffff',
                  border: '1px solid #e8e0d0',
                }}
              >
                <div style={{ fontSize: 9.5, color: '#6b6358', fontWeight: 600 }}>{m.label}</div>
                <div style={{ fontSize: 12.5, fontWeight: 800, color: '#161411' }}>{m.value}</div>
                <div style={{ fontSize: 9.5, color: '#15803d', fontWeight: 600 }}>{m.note}</div>
              </div>
            ))}
          </div>

          <ul
            style={{
              margin: 0,
              paddingLeft: 16,
              fontSize: 10.5,
              color: '#44403c',
              lineHeight: 1.5,
            }}
          >
            {report.sections.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>

        <button
          type="button"
          data-demo-report-export="true"
          onClick={onExportReport}
          style={{
            minHeight: 32,
            padding: '0 12px',
            borderRadius: 999,
            border: 0,
            background: reportExported ? 'rgba(21, 128, 61, 0.14)' : '#161411',
            color: reportExported ? '#15803d' : '#fffdf9',
            fontSize: 11,
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            cursor: 'pointer',
          }}
        >
          {reportExported ? <Check size={13} aria-hidden="true" /> : null}
          <span>{reportExported ? 'Exported to Board Packet' : report.exportLabel}</span>
        </button>
      </div>
    </div>
  );
}
