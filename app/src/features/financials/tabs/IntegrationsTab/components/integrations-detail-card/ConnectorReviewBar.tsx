import React from 'react';

import { FINANCIAL_NEUTRAL_SURFACE } from '../../../../theme/financialGlassTheme';
const formatLabel = (value: unknown, fallback = 'Draft'): string => {
  if (typeof value !== 'string' || !value) return fallback;
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

function recordedActivity(value: unknown): string {
  const timestamp = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString() : 'Not recorded';
}

interface ConnectorReviewBarProps {
  connectorMeta: unknown;
  lastSyncedAt: unknown;
}

export const ConnectorReviewBar = ({ connectorMeta, lastSyncedAt }: ConnectorReviewBarProps) => {
  const meta = asRecord(connectorMeta);
  if (!meta) return null;

  const review = asRecord(meta.review);

  const reconciliationStatus =
    asRecord(meta.latest_reconciliation)?.status ||
    asRecord(review?.reconciliation)?.status ||
    'pending';
  const warningCount = meta.latest_warning_count ?? review?.warningCount ?? 0;
  const errorCount = meta.latest_error_count ?? review?.errorCount ?? 0;
  const certificationStatus = meta.certification_status || 'draft';

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
        gap: '0.5rem',
        marginBottom: '0.75rem',
      }}
    >
      {[
        { label: 'Certification', value: formatLabel(certificationStatus) },
        { label: 'Reconciliation', value: formatLabel(reconciliationStatus, 'Pending') },
        { label: 'Warnings', value: String(warningCount) },
        { label: 'Errors', value: String(errorCount) },
        {
          label: 'Recorded sync activity',
          value: recordedActivity(lastSyncedAt),
        },
      ].map((item) => (
        <div
          key={item.label}
          style={{
            padding: '0.55rem 0.65rem',
            borderRadius: '10px',
            background: FINANCIAL_NEUTRAL_SURFACE.background,
            border: '1px solid rgba(0,0,0,0.06)',
          }}
        >
          <div
            style={{
              fontSize: '0.58rem',
              fontWeight: '700',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: 'var(--ml-color-text-muted, #999)',
              marginBottom: '0.2rem',
            }}
          >
            {item.label}
          </div>
          <div
            style={{
              fontSize: '0.72rem',
              fontWeight: '700',
              color: 'var(--ml-color-text-primary, #222)',
              lineHeight: 1.4,
            }}
          >
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );
};
