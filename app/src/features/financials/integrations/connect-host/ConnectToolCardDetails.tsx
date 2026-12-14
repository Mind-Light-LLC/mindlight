import React from 'react';
import type { ConnectorReadinessEntry } from '@api/domains/integrations';
import type { ConnectorPreviewMetric } from '@config/integrations/catalog';
import {
  BACKGROUND_SYNC_COPY,
  computePortingProgress,
  formatSyncedStatusLine,
} from './connectToolsV8Data';
import styles from './connectToolsDrawer.module.css';

type Porting = ReturnType<typeof computePortingProgress>;

export function ConnectToolCardDetails(props: {
  specKey: string;
  displayName: string;
  isBusy: boolean;
  isConnected: boolean;
  porting: Porting;
  portingCountLine: string;
  sliceSuffix: string;
  realMetrics: readonly ConnectorPreviewMetric[];
  readiness: ConnectorReadinessEntry | null;
}) {
  const { specKey, displayName, isBusy, isConnected, porting } = props;
  if (isBusy) {
    return (
      <div data-testid={`connect-tool-porting-details-${specKey}`} className={styles.stack}>
        <div className={styles.progressTrack}>
          <div
            role="progressbar"
            aria-label={`${displayName} live porting progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={porting.totalSource > 0 ? porting.pct : undefined}
            className={styles.progressFill}
            style={{
              width: porting.totalSource > 0 ? `${porting.pct}%` : '24%',
              background: 'var(--ml-color-accent-gold)',
            }}
          />
        </div>
        <div className={styles.statusRow}>
          {props.portingCountLine}
          {props.sliceSuffix}
        </div>
        <p>Runs in 20s background slices. Closing this drawer never interrupts the import.</p>
      </div>
    );
  }
  if (!isConnected) return null;
  return (
    <div data-testid={`connect-tool-synced-details-${specKey}`} className={styles.stack}>
      {props.realMetrics.length > 0 ? (
        <div className={styles.metricsGrid}>
          {props.realMetrics.map((metric) => (
            <div key={metric.label}>
              <span className={styles.metricValue}>{metric.value}</span>
              <span className={styles.metricLabel}>{metric.label}</span>
            </div>
          ))}
        </div>
      ) : null}
      {porting.quarantinedCount > 0 ? (
        <div data-testid={`connect-tool-quarantined-${specKey}`} className={styles.statusRow}>
          {`${porting.quarantinedCount} flagged for review · 0 silently dropped`}
        </div>
      ) : null}
      <div className={styles.recentLine}>{formatSyncedStatusLine(props.readiness)}</div>
      <p>{BACKGROUND_SYNC_COPY}</p>
    </div>
  );
}
