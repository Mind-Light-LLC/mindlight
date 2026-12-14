import React from 'react';
import { openMemoryHub } from '@lib/openMemoryHub';
import type { AuditEvent, AuditEventType } from '@api';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANTS_ACCENT,
  grantsGlass,
} from '../../grantWorkspaceTokens';
import { useGrantAuditEvents } from '../../hooks/useGrantAuditEvents';

/**
 * The Audit stage panel: folds into Memory and files, Who did what (link out via
 * `openMemoryHub('audit')`), and renders the append-only audit feed for this
 * application newest-first from `useGrantAuditEvents` (`@api` only).
 */

export interface AuditPanelProps {
  applicationId: string;
}

const EVENT_TYPE_LABELS: Record<AuditEventType, string> = {
  ingestion: 'Ingestion',
  eligibility: 'Eligibility',
  draft: 'Draft',
  approval: 'Approval',
  export: 'Export',
  edit: 'Edit',
};

/** Short, human timestamp; falls back to the raw string when unparseable. */
function formatTimestamp(iso: string): string {
  if (!iso) return '';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString();
}

/**
 * A compact, single-line provenance summary from the row's `detail` object. Renders
 * a few known keys in a stable order, then any remaining scalar keys, so a drifted
 * writer's extra fields still surface without breaking the layout. Returns '' when
 * there is nothing renderable.
 */
function provenanceLine(detail: Record<string, unknown> | null): string {
  if (!detail) return '';
  const parts: string[] = [];
  for (const [key, value] of Object.entries(detail)) {
    if (value === null || typeof value === 'object') continue;
    parts.push(`${key}: ${String(value)}`);
  }
  return parts.join(' • ');
}

function actorLabel(actorId: string | null): string {
  return actorId ? `Actor ${actorId.slice(0, 8)}` : 'System';
}

const AuditEventRow: React.FC<{ event: AuditEvent }> = ({ event }) => {
  const provenance = provenanceLine(event.detail);
  return (
    <li
      data-testid="audit-event-row"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.2rem',
        padding: '0.6rem 0.75rem',
        borderRadius: 12,
        border: `1px solid ${T.borderSubtle}`,
        background: T.bgSurface,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span
          style={{
            color: T.gold,
            background: T.goldSoft,
            borderRadius: '999px',
            padding: '0.08rem 0.5rem',
            fontSize: '0.68rem',
            fontWeight: 600,
          }}
        >
          {EVENT_TYPE_LABELS[event.eventType]}
        </span>
        <span style={{ color: T.muted, fontSize: '0.72rem' }}>{actorLabel(event.actorId)}</span>
        {event.createdAt && (
          <time
            dateTime={event.createdAt}
            style={{ color: T.muted, fontSize: '0.72rem', marginLeft: 'auto' }}
          >
            {formatTimestamp(event.createdAt)}
          </time>
        )}
      </div>
      <p
        title={event.summary}
        style={{
          color: T.ink,
          fontSize: '0.82rem',
          margin: 0,
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {event.summary}
      </p>
      {provenance && (
        <p
          data-testid="audit-event-provenance"
          style={{ color: T.muted, fontSize: '0.72rem', margin: 0 }}
        >
          {provenance}
        </p>
      )}
    </li>
  );
};

const AuditPanel: React.FC<AuditPanelProps> = ({ applicationId }) => {
  const { events, loading, error } = useGrantAuditEvents(applicationId);
  const hasEvents = events.length > 0;

  return (
    <section
      data-testid="audit-panel"
      aria-label="Audit"
      style={{
        ...grantsGlass('surface'),
        borderRadius: 22,
        padding: '20px 24px 22px',
        background: T.card,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        fontFamily: T.font,
      }}
    >
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h3
          style={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
            color: GRANTS_ACCENT,
            margin: 0,
          }}
        >
          Audit
        </h3>
        <span style={{ fontSize: 12, color: T.muted }}>in Memory and files, Who did what</span>
      </header>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '10px 12px',
          borderRadius: 12,
          background: T.bgSurface,
        }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: T.ink }}>
            Audit, in Memory and files
          </div>
          <p role="status" style={{ color: T.muted, fontSize: 12, margin: '2px 0 0' }}>
            An append-only record of every extraction, decision, and approval for this application,
            newest first.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openMemoryHub('audit')}
          style={{
            height: 36,
            padding: '0 16px',
            borderRadius: 9999,
            border: `1px solid ${T.borderStrong}`,
            background: 'transparent',
            color: T.ink,
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          Open Memory and files
        </button>
      </div>

      {error && (
        <p role="alert" style={{ color: T.gold, fontSize: '0.82rem', margin: 0 }}>
          The audit trail could not load. {error}
        </p>
      )}

      {loading && !hasEvents && (
        <p role="status" style={{ color: T.muted, fontSize: '0.8rem', margin: 0 }}>
          Loading the audit trail...
        </p>
      )}

      {!loading && !hasEvents && !error && (
        <p style={{ color: T.muted, fontSize: '0.8rem', margin: 0 }}>
          No audit events have been recorded for this application yet.
        </p>
      )}

      {hasEvents && (
        <ol
          data-testid="audit-feed"
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
          }}
        >
          {events.map((event) => (
            <AuditEventRow
              key={event.id || `${event.eventType}-${event.createdAt}`}
              event={event}
            />
          ))}
        </ol>
      )}
    </section>
  );
};

export default AuditPanel;
