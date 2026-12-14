import React from 'react';
import { ink } from '@/styles/palette';
import { uptimeCellColor, type UptimeCell } from '../statusModel';

type Props = {
  cells: UptimeCell[];
  componentName: string;
};

const styles: Record<string, React.CSSProperties> = {
  track: {
    display: 'flex',
    gap: '2px',
    alignItems: 'stretch',
    height: '32px',
    marginTop: '0.75rem',
  },
  bar: {
    flex: '1 1 0',
    minWidth: '2px',
    borderRadius: '2px',
  },
  scale: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '0.7rem',
    color: ink[500],
    marginTop: '0.35rem',
  },
};

function describe(cell: UptimeCell): string {
  if (cell.uptimePct === null) return `${cell.day}: not measured`;
  return `${cell.day}: ${cell.uptimePct.toFixed(2)}% across ${cell.sampleCount} checks`;
}

/**
 * One bar per day. A day nobody sampled renders in the muted neutral rather
 * than green, because "we did not look" and "it was fine" are different claims.
 */
const StatusUptimeBar: React.FC<Props> = ({ cells, componentName }) => {
  const measured = cells.filter((cell) => cell.uptimePct !== null).length;

  return (
    <div>
      <div
        style={styles.track}
        role="img"
        aria-label={`${componentName} daily uptime for the last ${cells.length} days. ${measured} days measured.`}
      >
        {cells.map((cell) => (
          <div
            key={cell.day}
            style={{ ...styles.bar, background: uptimeCellColor(cell) }}
            title={describe(cell)}
          />
        ))}
      </div>
      <div style={styles.scale}>
        <span>{cells.length} days ago</span>
        <span>Today</span>
      </div>
    </div>
  );
};

export default StatusUptimeBar;
