import React from 'react';
import type { AuditEvent, AuditEventType } from '@api';
import { GRANT_WORKSPACE_TOKENS as T } from '../../grantWorkspaceTokens';

/**
 * One row of the org-wide Governance Audit Log feed. Shows the event-type badge, the
 * application it belongs to (label resolved by the parent, already including the
 * short-id fallback), the actor (or a neutral "System" label for a parser or system
 * event), the timestamp, the clamped summary, and a compact provenance line derived
 * from the row's `detail` when present. Styling mirrors the per-application
 * `AuditPanel`. No external links, mindlight.studio only, no em dashes.
 */

export interface OrgAuditRowProps {
  event: AuditEvent;
  /** Resolved by the parent; already includes the short-id fallback. */
  applicationLabel: string;
}

export const EVENT_TYPE_LABELS: Record<AuditEventType, string> = {
  ingestion: 'Ingestion',
  eligibility: 'Eligibility',
  draft: 'Draft',
  approval: 'Approval',
  export: 'Export',
  edit: 'Edit',
};

/** Short, human timestamp; falls back to the raw string when unparseable. */
export function formatTimestamp(iso: string): string {
  if (!iso) return '';
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return iso;
  return new Date(parsed).toLocaleString();
}

/**
 * A compact, single-line provenance summary from the row's `detail` object. Renders
 * each scalar key in order so a drifted writer's extra fields still surface without
 * breaking the layout. Returns '' when there is nothing renderable.
 */
export function provenanceLine(detail: Record<string, unknown> | null): string {
  if (!detail) return '';
  const parts: string[] = [];
  for (const [key, value] of Object.entries(detail)) {
    if (value === null || typeof value === 'object') continue;
    parts.push(`${key}: ${String(value)}`);
  }
  return parts.join(' • ');
}

/** Neutral "System" label for a null actor; otherwise a short actor id. */
export function actorLabel(actorId: string | null): string {
  return actorId ? `Actor ${actorId.slice(0, 8)}` : 'System';
}

const OrgAuditRow: React.FC<OrgAuditRowProps> = ({ event, applicationLabel }) => {
  const provenance = provenanceLine(event.detail);
  return (
    <li
      data-testid="org-audit-row"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.2rem',
        padding: '0.5rem 0.6rem',
        borderRadius: '0.5rem',
        border: `1px solid ${T.borderSubtle}`,
        background: T.card,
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
        <span
          data-testid="org-audit-row-application"
          title={applicationLabel}
          style={{
            color: T.ink,
            fontSize: '0.72rem',
            fontWeight: 600,
            maxWidth: '100%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {applicationLabel}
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
          data-testid="org-audit-row-provenance"
          style={{ color: T.muted, fontSize: '0.72rem', margin: 0 }}
        >
          {provenance}
        </p>
      )}
    </li>
  );
};

export default OrgAuditRow;
