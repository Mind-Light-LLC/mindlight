import React from 'react';
import {
  ArrowLeft,
  Sparkles,
  CheckCircle2,
  Calendar,
  MessageSquare,
  Building2,
  History,
} from 'lucide-react';
import type { EventOrgContextSummary } from './eventOrgDraft';

export interface EventDraftingPanelProps {
  orgContext: EventOrgContextSummary;
  pastEventCount: number;
  accent: string;
}

export const EventDraftingPanel: React.FC<EventDraftingPanelProps> = ({
  orgContext,
  pastEventCount,
  accent,
}) => {
  const signals = [
    {
      icon: <Building2 size={14} />,
      label: 'What your nonprofit does',
      detail: orgContext.missionSummary || `${orgContext.orgName} (${orgContext.causeLabel})`,
    },
    {
      icon: <MessageSquare size={14} />,
      label: 'Recent meeting notes & Team Chat',
      detail:
        orgContext.recentNotes[0]?.summary ||
        'Checking recent Google Meet, Granola, Wispr, and Team Chat notes',
    },
    {
      icon: <Calendar size={14} />,
      label: 'Current season & timing',
      detail: orgContext.seasonalPattern,
    },
    {
      icon: <History size={14} />,
      label: 'Previous events',
      detail:
        pastEventCount > 0
          ? `${pastEventCount} prior event${pastEventCount === 1 ? '' : 's'} on record`
          : 'No prior events yet; drafting fresh from your mission',
    },
  ];

  return (
    <div
      style={{
        padding: 20,
        borderRadius: 14,
        border: '1px solid var(--ml-color-border-subtle)',
        background: 'var(--ml-color-surface-card)',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Sparkles size={18} style={{ color: accent }} />
        <div>
          <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--ml-color-text-primary)' }}>
            Phil is drafting your event for {orgContext.orgName}
          </div>
          <div style={{ fontSize: 12, color: 'var(--ml-color-text-muted)' }}>
            Pulling live org context so every field is editable and grounded in your real work.
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {signals.map((sig) => (
          <div
            key={sig.label}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              padding: '10px 12px',
              borderRadius: 10,
              border: '1px solid var(--ml-color-border-subtle)',
              background: 'var(--ml-color-bg-elevated)',
            }}
          >
            <span style={{ color: accent, marginTop: 2, flexShrink: 0 }}>{sig.icon}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--ml-color-text-primary)' }}>
                {sig.label}
              </div>
              <div style={{ fontSize: 12, color: 'var(--ml-color-text-muted)', marginTop: 2 }}>
                {sig.detail}
              </div>
            </div>
            <CheckCircle2
              size={14}
              style={{ color: 'var(--ml-color-success-ink)', marginTop: 2, flexShrink: 0 }}
            />
          </div>
        ))}
      </div>
    </div>
  );
};

export interface EventOrgSummaryCardProps {
  orgContext: EventOrgContextSummary;
  pastEventCount: number;
  accent: string;
}

export const EventOrgSummaryCard: React.FC<EventOrgSummaryCardProps> = ({
  orgContext,
  pastEventCount,
  accent,
}) => (
  <div
    style={{
      padding: 16,
      borderRadius: 14,
      border: '1px solid var(--ml-color-border-subtle)',
      background: 'var(--ml-color-surface-card)',
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
    }}
  >
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <Sparkles size={14} style={{ color: accent }} />
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: accent,
        }}
      >
        What Phil knows about {orgContext.orgName}
      </span>
    </div>

    <div style={{ fontSize: 12, color: 'var(--ml-color-text-primary)', lineHeight: 1.45 }}>
      {orgContext.missionSummary || `${orgContext.orgName} · ${orgContext.causeLabel}`}
    </div>

    {orgContext.recentNotes.length > 0 ? (
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 10,
          background: 'var(--ml-color-bg-elevated)',
          border: '1px solid var(--ml-color-border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
        }}
      >
        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--ml-color-text-primary)' }}>
          Latest team signal ({orgContext.recentNotes[0].when})
        </span>
        <span style={{ fontSize: 12, color: 'var(--ml-color-text-muted)' }}>
          {orgContext.recentNotes[0].summary}
        </span>
      </div>
    ) : null}

    <div style={{ fontSize: 11, color: 'var(--ml-color-text-muted)' }}>
      {pastEventCount > 0
        ? `${pastEventCount} previous event${pastEventCount === 1 ? '' : 's'} ready to reuse · ${orgContext.seasonalPattern}`
        : `Ready to draft for ${orgContext.seasonalPattern}`}
    </div>
  </div>
);

export const EventComposeToolbar: React.FC<{
  accent: string;
  provenance: string | null;
  onChangeType: () => void;
  onRedraft: () => void;
}> = ({ accent, provenance, onChangeType, onRedraft }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        flexWrap: 'wrap',
      }}
    >
      <button
        type="button"
        onClick={onChangeType}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '6px 12px',
          borderRadius: 999,
          border: '1px solid var(--ml-color-border-subtle)',
          background: 'var(--ml-color-surface-card)',
          color: 'var(--ml-color-text-primary)',
          fontSize: 12,
          fontWeight: 500,
          cursor: 'pointer',
        }}
      >
        <ArrowLeft size={13} />
        Change event type
      </button>
      <button
        type="button"
        onClick={onRedraft}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '6px 12px',
          borderRadius: 999,
          border: `1px solid ${accent}`,
          background: 'var(--ml-color-bg-elevated)',
          color: accent,
          fontSize: 12,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        <Sparkles size={13} />
        Re-draft with Phil
      </button>
    </div>
    {provenance ? (
      <div
        style={{
          padding: '10px 12px',
          borderRadius: 10,
          border: '1px solid var(--ml-color-border-subtle)',
          background: 'var(--ml-color-bg-elevated)',
          fontSize: 12,
          color: 'var(--ml-color-text-primary)',
        }}
      >
        {provenance}
      </div>
    ) : null}
  </div>
);
