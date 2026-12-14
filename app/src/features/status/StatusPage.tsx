import React from 'react';
import { ink, line, semantic, surface } from '@/styles/palette';
import StatusComponentRow from './components/StatusComponentRow';
import StatusIncidentList from './components/StatusIncidentList';
import { useStatusSnapshot } from './hooks/useStatusSnapshot';
import {
  STATUS_TONE,
  checkBySlug,
  overallHeadline,
  overallStatus,
  uptimeSeries,
} from './statusModel';

const styles: Record<string, React.CSSProperties> = {
  page: {
    background: surface.canvas,
    minHeight: '100vh',
    padding: '3rem 1.25rem 5rem',
  },
  shell: { maxWidth: '820px', margin: '0 auto' },
  kicker: {
    fontSize: '0.72rem',
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: ink[500],
    margin: 0,
  },
  h1: { fontSize: '2rem', fontWeight: 700, color: ink[900], margin: '0.5rem 0 0', lineHeight: 1.2 },
  banner: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    background: surface.raised,
    border: `1px solid ${line.base}`,
    borderRadius: '12px',
    padding: '1.25rem',
    margin: '1.5rem 0',
  },
  bannerDot: { width: '14px', height: '14px', borderRadius: '50%', flexShrink: 0 },
  bannerText: { fontSize: '1.1rem', fontWeight: 700, margin: 0 },
  meta: { fontSize: '0.78rem', color: ink[500], marginLeft: 'auto', textAlign: 'right' },
  h2: {
    fontSize: '0.72rem',
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    color: ink[500],
    margin: '2.5rem 0 0.75rem',
  },
  note: {
    background: surface.sunk,
    border: `1px solid ${line.base}`,
    borderRadius: '12px',
    padding: '1.25rem',
    fontSize: '0.85rem',
    color: ink[700],
    lineHeight: 1.65,
  },
  targetRow: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: '1rem',
    padding: '0.6rem 0',
    borderBottom: `1px solid ${line.faint}`,
    fontSize: '0.88rem',
    color: ink[700],
  },
  targetValue: { fontWeight: 700, color: ink[900], whiteSpace: 'nowrap' },
  state: {
    background: surface.raised,
    border: `1px solid ${line.base}`,
    borderRadius: '12px',
    padding: '2rem 1.25rem',
    textAlign: 'center',
    fontSize: '0.95rem',
    color: ink[600],
  },
  errorState: {
    background: surface.raised,
    border: `1px solid ${semantic.dangerDeep}`,
    borderRadius: '12px',
    padding: '2rem 1.25rem',
    textAlign: 'center',
    color: ink[800],
  },
  retry: {
    marginTop: '1rem',
    padding: '0.6rem 1.25rem',
    background: ink[900],
    color: surface.raised,
    border: 'none',
    borderRadius: '8px',
    fontSize: '0.85rem',
    fontWeight: 700,
    cursor: 'pointer',
  },
  footer: { fontSize: '0.78rem', color: ink[500], marginTop: '2.5rem', lineHeight: 1.7 },
};

/**
 * Targets, not promises. These are the numbers the service is built toward and
 * measured against. We do not publish a contractual availability commitment yet,
 * and saying so is more useful to a reader than an unbacked "99.9%".
 */
const TARGETS: Array<{ label: string; value: string }> = [
  { label: 'Availability target', value: '99.5% monthly' },
  { label: 'Recovery point objective (max data loss)', value: '24 hours today' },
  { label: 'Recovery time objective', value: 'Not yet measured' },
  { label: 'Support response, critical', value: '1 business day' },
];

export const StatusPage: React.FC = () => {
  const { snapshot, loading, error, refresh } = useStatusSnapshot();

  const body = () => {
    if (loading && !snapshot) {
      return (
        <p style={styles.state} role="status">
          Checking every component now.
        </p>
      );
    }

    if (error && !snapshot) {
      return (
        <div style={styles.errorState} role="alert">
          <p style={{ margin: 0, fontWeight: 700 }}>Could not reach the status service.</p>
          <p style={{ margin: '0.5rem 0 0', fontSize: '0.85rem', color: ink[600] }}>
            This page runs on the same platform it reports on, so this may itself be the outage.{' '}
            {error}
          </p>
          <button type="button" style={styles.retry} onClick={refresh}>
            Try again
          </button>
        </div>
      );
    }

    if (!snapshot || snapshot.components.length === 0) {
      return (
        <p style={styles.state} role="status">
          No components are published yet.
        </p>
      );
    }

    const checks = checkBySlug(snapshot.checks);
    return (
      <>
        {snapshot.components.map((component) => (
          <StatusComponentRow
            key={component.slug}
            component={component}
            check={checks.get(component.slug)}
            cells={uptimeSeries(snapshot.uptime, component.slug, snapshot.uptimeWindowDays)}
            windowDays={snapshot.uptimeWindowDays}
          />
        ))}
      </>
    );
  };

  const status = snapshot ? overallStatus(snapshot.checks) : 'unknown';
  const tone = STATUS_TONE[status];

  return (
    <main style={styles.page}>
      <div style={styles.shell}>
        <p style={styles.kicker}>Mind Light</p>
        <h1 style={styles.h1}>Platform status</h1>

        <div style={styles.banner}>
          <span style={{ ...styles.bannerDot, background: tone.color }} aria-hidden="true" />
          <p style={{ ...styles.bannerText, color: tone.color }}>
            {snapshot ? overallHeadline(status) : 'Checking'}
          </p>
          {snapshot ? (
            <span style={styles.meta}>
              Checked {new Date(snapshot.checkedAt).toLocaleTimeString()}
              <br />
              Refreshes every minute
            </span>
          ) : null}
        </div>

        <h2 style={styles.h2}>Components</h2>
        {body()}

        <h2 style={styles.h2}>Service targets</h2>
        <div style={styles.note}>
          {TARGETS.map((target) => (
            <div key={target.label} style={styles.targetRow}>
              <span>{target.label}</span>
              <span style={styles.targetValue}>{target.value}</span>
            </div>
          ))}
          <p style={{ margin: '0.9rem 0 0' }}>
            These are internal targets, not a contractual service level agreement. We do not offer
            an SLA with service credits yet. Recovery time has never been measured against a real
            restore, so we publish no number for it rather than an estimate.
          </p>
        </div>

        <h2 style={styles.h2}>Incident history</h2>
        <StatusIncidentList
          incidents={snapshot?.incidents ?? []}
          windowDays={snapshot?.uptimeWindowDays ?? 90}
        />

        <p style={styles.footer}>
          This status page runs on the same infrastructure it reports on, so a total outage would
          take it offline too. Independent off-platform monitoring is not in place yet. Uptime
          history begins the day this page shipped; earlier periods were not measured and are shown
          as gaps rather than filled in.
          <br />
          Something wrong that this page does not show? Write to{' '}
          <a href="mailto:support@mindlight.studio" style={{ color: ink[900] }}>
            support@mindlight.studio
          </a>
          .
        </p>
      </div>
    </main>
  );
};

export default StatusPage;
