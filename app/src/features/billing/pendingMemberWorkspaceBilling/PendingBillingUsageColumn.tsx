import React from 'react';

import type { PendingAiLimitContext } from './types';
import { cardShell } from './palette';
import { PendingBillingUsageBottomBlocks } from './PendingBillingUsageBottomBlocks';
import { PendingBillingUsageTopBlocks } from './PendingBillingUsageTopBlocks';

type Props = {
  openSection: string | null;
  onToggle: (id: string) => void;
  aiLimits: PendingAiLimitContext | null;
  philDailyUsed: number;
  philDailyCap: number;
  grantUsed: number;
  grantCap: number;
  pdfUsed: number;
  pdfCap: number;
  storageUsed: number;
  storageCap: number;
  personalPhil: number;
  lastPhilDay: string | null;
  grantResetHint: string | null;
  pdfResetHint: string | null;
};

export function PendingBillingUsageColumn({
  openSection,
  onToggle,
  aiLimits,
  philDailyUsed,
  philDailyCap,
  grantUsed,
  grantCap,
  pdfUsed,
  pdfCap,
  storageUsed,
  storageCap,
  personalPhil,
  lastPhilDay,
  grantResetHint,
  pdfResetHint,
}: Props) {
  return (
    <div
      style={{
        ...cardShell,
        padding: '0.85rem 0.95rem 0.75rem',
        background:
          'linear-gradient(165deg, rgba(245, 243, 255, 0.42) 0%, rgba(248, 250, 252, 0.96) 38%, rgba(245, 245, 240, 0.55) 100%)',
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
        Usage · organization totals
      </div>
      <p
        style={{
          margin: '4px 0 2px',
          fontSize: '0.66rem',
          color: '#94a3b8',
          lineHeight: 1.4,
        }}
      >
        Each row shows a thin usage bar; open it for what&apos;s left, reset timing, and notes.
        Counters are for this nonprofit only.
      </p>
      {aiLimits?.limits_adjusted ? (
        <p
          style={{
            margin: '6px 0 0',
            fontSize: '0.65rem',
            color: '#78716c',
            lineHeight: 1.45,
          }}
        >
          This workspace has custom AI or limit settings; numbers match what the product enforces
          server-side.
        </p>
      ) : null}
      {aiLimits?.phil_model_route === 'economy' ? (
        <p
          style={{
            margin: '4px 0 0',
            fontSize: '0.65rem',
            color: '#5b21b6',
            lineHeight: 1.45,
          }}
        >
          Phil is running in <strong>efficiency mode</strong> (lighter model) for this workspace.
        </p>
      ) : null}

      <PendingBillingUsageTopBlocks
        openSection={openSection}
        onToggle={onToggle}
        philDailyUsed={philDailyUsed}
        philDailyCap={philDailyCap}
        grantUsed={grantUsed}
        grantCap={grantCap}
        lastPhilDay={lastPhilDay}
        grantResetHint={grantResetHint}
      />

      <PendingBillingUsageBottomBlocks
        openSection={openSection}
        onToggle={onToggle}
        pdfUsed={pdfUsed}
        pdfCap={pdfCap}
        pdfResetHint={pdfResetHint}
        storageUsed={storageUsed}
        storageCap={storageCap}
        personalPhil={personalPhil}
      />
    </div>
  );
}
