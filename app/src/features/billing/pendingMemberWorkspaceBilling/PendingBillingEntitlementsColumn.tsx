import React from 'react';

import { ExpandableMetricRow } from './ExpandableMetricRow';
import type { AiryPalette } from './palette';
import { cardShell } from './palette';

type PlanRow = {
  id: string;
  label: string;
  summary?: string;
  blurb?: string;
  detail?: string;
  palette: AiryPalette;
};

type Props = {
  planRows: PlanRow[];
  openSection: string | null;
  onToggle: (id: string) => void;
};

export function PendingBillingEntitlementsColumn({ planRows, openSection, onToggle }: Props) {
  return (
    <div
      style={{
        ...cardShell,
        padding: '0.85rem 0.95rem 0.75rem',
        background:
          'linear-gradient(165deg, rgba(255, 251, 235, 0.55) 0%, rgba(255, 255, 255, 0.94) 45%, rgba(245, 245, 240, 0.5) 100%)',
      }}
    >
      <div
        style={{
          fontSize: '0.62rem',
          fontWeight: 800,
          letterSpacing: '0.11em',
          textTransform: 'uppercase',
          color: '#64748b',
        }}
      >
        Plan entitlements
      </div>
      <p
        style={{
          margin: '4px 0 2px',
          fontSize: '0.66rem',
          color: '#94a3b8',
          lineHeight: 1.4,
        }}
      >
        Each row names the entitlement; the text below explains what it is, what you can do, and
        your limit on this workspace&apos;s tier. Tap the row for extra detail.
      </p>
      <div style={{ marginTop: 2 }}>
        {planRows.map((row) => (
          <ExpandableMetricRow
            key={row.id}
            sectionId={row.id}
            openSection={openSection}
            onToggle={onToggle}
            label={row.label}
            summary={row.summary}
            blurb={row.blurb}
            detail={row.detail}
            palette={row.palette}
          />
        ))}
      </div>
    </div>
  );
}
