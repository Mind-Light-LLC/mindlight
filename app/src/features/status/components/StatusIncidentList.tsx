import React from 'react';
import { ink, line, semantic, surface } from '@/styles/palette';
import type { StatusIncident } from '@api/domains/statusPublic';
import { INCIDENT_STATUS_LABEL, SEVERITY_LABEL } from '../statusModel';

type Props = {
  incidents: StatusIncident[];
  windowDays: number;
};

const SEVERITY_COLOR: Record<StatusIncident['severity'], string> = {
  maintenance: ink[500],
  degraded: semantic.warningDeep,
  partial_outage: semantic.warningDeep,
  major_outage: semantic.dangerDeep,
};

const styles: Record<string, React.CSSProperties> = {
  empty: {
    background: surface.sunk,
    border: `1px solid ${line.base}`,
    borderRadius: '12px',
    padding: '1.25rem',
    fontSize: '0.9rem',
    color: ink[600],
  },
  item: {
    background: surface.raised,
    border: `1px solid ${line.base}`,
    borderRadius: '12px',
    padding: '1.25rem',
    marginBottom: '0.75rem',
  },
  head: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.5rem',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  title: { fontSize: '0.95rem', fontWeight: 700, color: ink[900], margin: 0 },
  badge: { fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.04em' },
  summary: { fontSize: '0.88rem', color: ink[700], lineHeight: 1.6, margin: '0.5rem 0 0' },
  meta: { fontSize: '0.75rem', color: ink[500], marginTop: '0.5rem' },
};

function formatRange(incident: StatusIncident): string {
  const started = new Date(incident.started_at).toLocaleString();
  if (!incident.resolved_at) return `Started ${started}. Ongoing.`;
  return `${started} to ${new Date(incident.resolved_at).toLocaleString()}.`;
}

const StatusIncidentList: React.FC<Props> = ({ incidents, windowDays }) => {
  if (incidents.length === 0) {
    return (
      <p style={styles.empty}>
        No incidents have been posted in the last {windowDays} days. This page began recording on
        the day it shipped, so an empty history here means nothing was posted, not that nothing
        happened before then.
      </p>
    );
  }

  return (
    <div>
      {incidents.map((incident) => (
        <article key={incident.id} style={styles.item}>
          <div style={styles.head}>
            <h3 style={styles.title}>{incident.title}</h3>
            <span style={{ ...styles.badge, color: SEVERITY_COLOR[incident.severity] }}>
              {SEVERITY_LABEL[incident.severity]} · {INCIDENT_STATUS_LABEL[incident.status]}
            </span>
          </div>
          <p style={styles.summary}>{incident.summary}</p>
          <p style={styles.meta}>
            {formatRange(incident)}
            {incident.component_slugs.length > 0
              ? ` Affected: ${incident.component_slugs.join(', ')}.`
              : ''}
          </p>
        </article>
      ))}
    </div>
  );
};

export default StatusIncidentList;
