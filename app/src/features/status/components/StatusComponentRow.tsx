import React from 'react';
import { ink, line, surface } from '@/styles/palette';
import type { StatusCheck, StatusComponent } from '@api/domains/statusPublic';
import { STATUS_TONE, formatUptime, windowUptime, type UptimeCell } from '../statusModel';
import StatusUptimeBar from './StatusUptimeBar';

type Props = {
  component: StatusComponent;
  check: StatusCheck | undefined;
  cells: UptimeCell[];
  windowDays: number;
};

const styles: Record<string, React.CSSProperties> = {
  card: {
    background: surface.raised,
    border: `1px solid ${line.base}`,
    borderRadius: '12px',
    padding: '1.25rem',
    marginBottom: '0.75rem',
  },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.75rem',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  name: { fontSize: '1rem', fontWeight: 700, color: ink[900], margin: 0 },
  description: { fontSize: '0.85rem', color: ink[600], margin: '0.25rem 0 0' },
  statusWrap: { display: 'flex', alignItems: 'center', gap: '0.5rem' },
  dot: { width: '10px', height: '10px', borderRadius: '50%', flexShrink: 0 },
  statusLabel: { fontSize: '0.85rem', fontWeight: 700 },
  note: { fontSize: '0.78rem', color: ink[500], margin: '0.5rem 0 0' },
  footer: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '0.5rem',
    justifyContent: 'space-between',
    fontSize: '0.78rem',
    color: ink[500],
    marginTop: '0.5rem',
  },
};

const StatusComponentRow: React.FC<Props> = ({ component, check, cells, windowDays }) => {
  const status = check?.status ?? 'unknown';
  const tone = STATUS_TONE[status];
  const uptime = windowUptime(cells);
  const hasSeries = cells.some((cell) => cell.uptimePct !== null);

  return (
    <section style={styles.card} aria-labelledby={`status-${component.slug}`}>
      <div style={styles.header}>
        <div>
          <h3 id={`status-${component.slug}`} style={styles.name}>
            {component.name}
          </h3>
          <p style={styles.description}>{component.description}</p>
        </div>
        <div style={styles.statusWrap}>
          <span style={{ ...styles.dot, background: tone.color }} aria-hidden="true" />
          <span style={{ ...styles.statusLabel, color: tone.color }}>{tone.label}</span>
        </div>
      </div>

      {check?.note ? <p style={styles.note}>{check.note}</p> : null}

      {hasSeries ? (
        <>
          <StatusUptimeBar cells={cells} componentName={component.name} />
          <div style={styles.footer}>
            <span>
              {formatUptime(uptime)} over the last {windowDays} days
            </span>
            {typeof check?.latencyMs === 'number' ? <span>{check.latencyMs} ms now</span> : null}
          </div>
        </>
      ) : (
        <div style={styles.footer}>
          <span>No recorded history yet. Measurement starts from the day this page shipped.</span>
          {typeof check?.latencyMs === 'number' ? <span>{check.latencyMs} ms now</span> : null}
        </div>
      )}
    </section>
  );
};

export default StatusComponentRow;
