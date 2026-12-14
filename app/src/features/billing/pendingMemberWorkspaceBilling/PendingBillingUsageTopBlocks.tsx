import React from 'react';

import { ExpandableMetricRow } from './ExpandableMetricRow';
import { METER, PENDING_AIRY } from './palette';
import { UsageMeterBar } from './UsageMeterBar';

/** Whole percent of capacity still available (0–100). */
function usageRemainingPercent(used: number, cap: number): number {
  if (!Number.isFinite(cap) || cap <= 0) return 100;
  const raw = ((cap - used) / cap) * 100;
  return Math.max(0, Math.min(100, raw));
}

function usageRemainingSummary(used: number, cap: number): string {
  const pct = Math.floor(usageRemainingPercent(used, cap));
  return `Usage remaining ${pct}%`;
}

type Props = {
  openSection: string | null;
  onToggle: (id: string) => void;
  philDailyUsed: number;
  philDailyCap: number;
  grantUsed: number;
  grantCap: number;
  lastPhilDay: string | null;
  grantResetHint: string | null;
};

export function PendingBillingUsageTopBlocks({
  openSection,
  onToggle,
  philDailyUsed,
  philDailyCap,
  grantUsed,
  grantCap,
  lastPhilDay,
  grantResetHint,
}: Props) {
  return (
    <>
      <ExpandableMetricRow
        sectionId="usage-readme"
        openSection={openSection}
        onToggle={onToggle}
        label="How to read these numbers"
        summary="Info"
        palette={PENDING_AIRY.info}
        inlineMeter={
          <UsageMeterBar
            used={0}
            cap={1}
            color="#a16207"
            height={4}
            uncapped
            trackBackground={PENDING_AIRY.info.meterTrack}
          />
        }
        detail="All usage here is combined for the entire workspace (every member and admin). It is not broken down by individual. Phil “today” can include any teammate; your own history is in “Your Phil activity” at the bottom of this column."
      />

      {philDailyCap === Infinity ? (
        <ExpandableMetricRow
          sectionId="usage-phil"
          openSection={openSection}
          onToggle={onToggle}
          label="Phil · prompts (today)"
          summary="Usage remaining 100%"
          palette={PENDING_AIRY.phil}
          inlineMeter={
            <UsageMeterBar
              used={philDailyUsed}
              cap={1}
              color={METER.phil}
              height={4}
              uncapped
              trackBackground={PENDING_AIRY.phil.meterTrack}
            />
          }
          detail="Organization-wide total for the current day. This tier has no pooled daily cap. Your personal count for this org is listed separately below—it will often differ."
          expandedContent={
            <>
              <p style={{ margin: '0 0 6px' }}>
                <strong>{philDailyUsed}</strong> prompts recorded today (org-wide).
              </p>
              {lastPhilDay ? (
                <p style={{ margin: 0 }}>
                  Last org-wide Phil usage we recorded: <strong>{lastPhilDay}</strong> (calendar day
                  in UTC).
                </p>
              ) : null}
            </>
          }
        />
      ) : (
        <ExpandableMetricRow
          sectionId="usage-phil"
          openSection={openSection}
          onToggle={onToggle}
          label="Phil · prompts (today)"
          summary={usageRemainingSummary(philDailyUsed, philDailyCap)}
          palette={PENDING_AIRY.phil}
          inlineMeter={
            <UsageMeterBar
              used={philDailyUsed}
              cap={philDailyCap}
              color={METER.phil}
              height={4}
              trackBackground={PENDING_AIRY.phil.meterTrack}
            />
          }
          detail="Organization usage versus the daily allowance on this tier. Shared across all workspace accounts. Enforcement matches this allowance server-side."
          expandedContent={
            <>
              <p style={{ margin: '0 0 6px' }}>
                <strong>{philDailyUsed}</strong> of <strong>{philDailyCap}</strong> prompts today ·{' '}
                <strong>{Math.max(0, philDailyCap - philDailyUsed)}</strong> left · Pool resets at{' '}
                <strong>midnight UTC</strong>.
              </p>
              {lastPhilDay ? (
                <p style={{ margin: 0 }}>
                  Last org-wide Phil usage recorded: <strong>{lastPhilDay}</strong>.
                </p>
              ) : null}
            </>
          }
        />
      )}

      {grantCap === 0 ? (
        <ExpandableMetricRow
          sectionId="usage-grant"
          openSection={openSection}
          onToggle={onToggle}
          label="Grant AI writes (month)"
          summary="Not included"
          palette={PENDING_AIRY.amber}
          detail="This subscription tier does not include AI grant authoring. Upgrading unlocks grant writes subject to plan limits."
        />
      ) : grantCap === Infinity ? (
        <ExpandableMetricRow
          sectionId="usage-grant"
          openSection={openSection}
          onToggle={onToggle}
          label="Grant AI writes (month)"
          summary="Usage remaining 100%"
          palette={PENDING_AIRY.amber}
          inlineMeter={
            <UsageMeterBar
              used={grantUsed}
              cap={1}
              color={METER.grants}
              height={4}
              uncapped
              trackBackground={PENDING_AIRY.amber.meterTrack}
            />
          }
          detail="Total AI-assisted grant actions recorded for the workspace in the current billing month. No monthly cap on this tier."
          expandedContent={
            <>
              <p style={{ margin: '0 0 6px' }}>
                <strong>{grantUsed}</strong> writes this month (org-wide).
              </p>
              {grantResetHint ? (
                <p style={{ margin: 0 }}>
                  Next monthly reset reference: <strong>{grantResetHint}</strong> (from billing
                  data).
                </p>
              ) : null}
            </>
          }
        />
      ) : (
        <ExpandableMetricRow
          sectionId="usage-grant"
          openSection={openSection}
          onToggle={onToggle}
          label="Grant AI writes (month)"
          summary={usageRemainingSummary(grantUsed, grantCap)}
          palette={PENDING_AIRY.amber}
          inlineMeter={
            <UsageMeterBar
              used={grantUsed}
              cap={grantCap}
              color={METER.grants}
              height={4}
              trackBackground={PENDING_AIRY.amber.meterTrack}
            />
          }
          detail="Organization usage versus the monthly AI grant write allowance."
          expandedContent={
            <>
              <p style={{ margin: '0 0 6px' }}>
                <strong>{grantUsed}</strong> of <strong>{grantCap}</strong> writes this month ·{' '}
                <strong>{Math.max(0, grantCap - grantUsed)}</strong> left.
              </p>
              {grantResetHint ? (
                <p style={{ margin: 0 }}>
                  Monthly window rolls forward after <strong>{grantResetHint}</strong>.
                </p>
              ) : null}
            </>
          }
        />
      )}
    </>
  );
}
