import React from 'react';

import { ExpandableMetricRow } from './ExpandableMetricRow';
import { formatBytes } from './formatters';
import { METER, PENDING_AIRY } from './palette';
import { UsageMeterBar } from './UsageMeterBar';

type Props = {
  openSection: string | null;
  onToggle: (id: string) => void;
  pdfUsed: number;
  pdfCap: number;
  pdfResetHint: string | null;
  storageUsed: number;
  storageCap: number;
  personalPhil: number;
};

export function PendingBillingUsageBottomBlocks({
  openSection,
  onToggle,
  pdfUsed,
  pdfCap,
  pdfResetHint,
  storageUsed,
  storageCap,
  personalPhil,
}: Props) {
  return (
    <>
      {pdfCap === Infinity ? (
        <ExpandableMetricRow
          sectionId="usage-pdf"
          openSection={openSection}
          onToggle={onToggle}
          label="PDF exports (month)"
          summary={`${pdfUsed} exports`}
          palette={PENDING_AIRY.rose}
          inlineMeter={
            <UsageMeterBar
              used={pdfUsed}
              cap={1}
              color={METER.pdf}
              height={4}
              uncapped
              trackBackground={PENDING_AIRY.rose.meterTrack}
            />
          }
          detail="Receipts, reports, and other PDFs generated from the workspace this billing month. No export cap on this tier."
          expandedContent={
            pdfResetHint ? (
              <p style={{ margin: 0 }}>
                Next monthly reset reference: <strong>{pdfResetHint}</strong>.
              </p>
            ) : null
          }
        />
      ) : (
        <ExpandableMetricRow
          sectionId="usage-pdf"
          openSection={openSection}
          onToggle={onToggle}
          label="PDF exports (month)"
          summary={`${pdfUsed} / ${pdfCap}`}
          palette={PENDING_AIRY.rose}
          inlineMeter={
            <UsageMeterBar
              used={pdfUsed}
              cap={pdfCap}
              color={METER.pdf}
              height={4}
              trackBackground={PENDING_AIRY.rose.meterTrack}
            />
          }
          detail="Exports count toward a monthly workspace cap on this tier."
          expandedContent={
            <>
              <p style={{ margin: '0 0 6px' }}>
                <strong>{Math.max(0, pdfCap - pdfUsed)}</strong> exports left this billing month.
              </p>
              {pdfResetHint ? (
                <p style={{ margin: 0 }}>
                  Monthly window rolls forward after <strong>{pdfResetHint}</strong>.
                </p>
              ) : null}
            </>
          }
        />
      )}

      <ExpandableMetricRow
        sectionId="usage-storage"
        openSection={openSection}
        onToggle={onToggle}
        label="File storage"
        summary={`${formatBytes(storageUsed)} / ${formatBytes(storageCap)}`}
        palette={PENDING_AIRY.ocean}
        inlineMeter={
          <UsageMeterBar
            used={storageUsed}
            cap={storageCap}
            color={METER.storage}
            height={4}
            trackBackground={PENDING_AIRY.ocean.meterTrack}
          />
        }
        detail="Shared file storage for the workspace (uploads and attachments), compared to the plan allocation."
        expandedContent={
          <p style={{ margin: 0 }}>
            <strong>{formatBytes(Math.max(0, storageCap - storageUsed))}</strong> still available
            under this plan.
          </p>
        }
      />

      <div style={{ marginTop: 2 }}>
        <ExpandableMetricRow
          sectionId="usage-yours"
          openSection={openSection}
          onToggle={onToggle}
          label="Your Phil activity"
          summary={`${personalPhil} in 30d`}
          palette={PENDING_AIRY.philPersonal}
          inlineMeter={
            <UsageMeterBar
              used={personalPhil}
              cap={1}
              color="#4f46e5"
              height={4}
              uncapped
              trackBackground={PENDING_AIRY.philPersonal.meterTrack}
            />
          }
          detail={`Signed-in Phil sessions tied to your account for this organization in the last 30 days (${personalPhil === 1 ? '1 session' : `${personalPhil} sessions`}). Not a quota—just your footprint. A zero here does not contradict workspace totals above while you are still pending access.`}
        />
      </div>
    </>
  );
}
