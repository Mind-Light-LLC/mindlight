import React, { useMemo, useState } from 'react';
import { getTierLimits } from '@lib/tierLimits';

import { ExpandableMetricRow } from '../pendingMemberWorkspaceBilling/ExpandableMetricRow';
import {
  formatBytes,
  formatMax,
  formatTokenCount,
} from '../pendingMemberWorkspaceBilling/formatters';
import {
  getEffectivePlanType,
  pdfMonthlyCap,
  storageCapBytes,
} from '../pendingMemberWorkspaceBilling/limitHelpers';
import {
  cardShell,
  METER,
  PENDING_AIRY,
  type AiryPalette,
} from '../pendingMemberWorkspaceBilling/palette';
import { UsageMeterBar } from '../pendingMemberWorkspaceBilling/UsageMeterBar';
import type { WorkspaceBillingSummary } from '../billingUsageTypes';
import {
  formatCapacityDetail,
  formatConversationsRemaining,
  formatPercentRemainingWhole,
} from '../philCapacityCopy';

type MeterConfig = {
  used: number;
  cap: number;
  color: string;
};

type MetricRow = {
  id: string;
  label: string;
  summary?: string;
  blurb?: string;
  detail?: string;
  palette: AiryPalette;
  notes?: string[];
  meter?: MeterConfig | null;
  /** One line under the meter, visible without expanding. See ExpandableMetricRow. */
  caption?: string;
  /** When set, usage meter appears only after expand (title-only collapsed row). */
  meterExpandedOnly?: boolean;
};

const formatFiniteCap = (value: number) => (Number.isFinite(value) ? value : 0);

function MetricCard({
  title,
  subtitle,
  rows,
  openSection,
  onToggle,
}: {
  title: string;
  subtitle: string;
  rows: MetricRow[];
  openSection: string | null;
  onToggle: (id: string) => void;
}) {
  return (
    <div
      style={{
        ...cardShell,
        background: 'linear-gradient(180deg, #ffffff 0%, #fcfaf6 100%)',
        padding: '1rem',
      }}
    >
      <div style={{ marginBottom: '0.75rem' }}>
        <div
          style={{
            fontSize: '0.66rem',
            fontWeight: 800,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: '#57534e',
            marginBottom: 4,
          }}
        >
          {title}
        </div>
        <div style={{ fontSize: '0.72rem', color: '#8a8377', lineHeight: 1.45 }}>{subtitle}</div>
      </div>

      {rows.map((row) => (
        <ExpandableMetricRow
          key={row.id}
          sectionId={row.id}
          openSection={openSection}
          onToggle={onToggle}
          label={row.label}
          summary={row.summary}
          blurb={row.blurb}
          detail={row.detail}
          caption={row.caption}
          palette={row.palette}
          inlineMeter={
            row.meter ? (
              <UsageMeterBar
                used={row.meter.used}
                cap={row.meter.cap}
                color={row.meter.color}
                trackBackground={row.palette.meterTrack}
              />
            ) : undefined
          }
          inlineMeterWhen={row.meterExpandedOnly ? 'expanded' : 'always'}
          expandedContent={
            row.notes?.length ? (
              <ul style={{ margin: 0, paddingLeft: '1rem' }}>
                {row.notes.map((note) => (
                  <li key={note} style={{ marginBottom: 4 }}>
                    {note}
                  </li>
                ))}
              </ul>
            ) : null
          }
        />
      ))}
    </div>
  );
}

export default function WorkspaceBillingMetricsCards({
  summary,
}: {
  summary: WorkspaceBillingSummary;
}) {
  const [openSection, setOpenSection] = useState<string | null>(null);
  const toggleSection = (id: string) => setOpenSection((prev) => (prev === id ? null : id));

  const rows = useMemo(() => {
    const effectivePlan = getEffectivePlanType(
      summary.org.plan_type,
      summary.org.trial_ends_at ?? null,
    );
    const effectivePlanForLimits = summary.aiLimits?.effective_tier || effectivePlan;
    const tier = getTierLimits(effectivePlanForLimits);
    const usage = summary.usage || {
      daily_requests_count: 0,
      grant_writes_monthly: 0,
      pdf_exports_monthly: 0,
      storage_bytes: 0,
    };

    const teamCap = tier.team?.max ?? 0;
    const grantCap = tier.grants?.maxWrites ?? 0;
    const pdfCap = pdfMonthlyCap(effectivePlanForLimits);
    const storageCap = storageCapBytes(effectivePlanForLimits);
    const monthlyTokenCap = Number(summary.aiLimits?.phil_monthly_token_cap) || 0;
    const monthlyTokenUsed = Number(summary.aiLimits?.phil_monthly_tokens_used) || 0;
    const monthlyTokenRemaining = Number(summary.aiLimits?.phil_monthly_tokens_remaining) || 0;
    const monthlyPercentRemaining =
      summary.aiLimits?.phil_monthly_percent_remaining ??
      (monthlyTokenCap > 0 ? (monthlyTokenRemaining / monthlyTokenCap) * 100 : null);
    const monthlyRequestCount = Number(summary.aiLimits?.phil_monthly_request_count) || 0;
    const promptTokens = Number(summary.aiLimits?.phil_monthly_tokens_prompt) || 0;
    const completionTokens = Number(summary.aiLimits?.phil_monthly_tokens_completion) || 0;

    const capInf = (n: number | undefined) =>
      n === undefined || n === null || !Number.isFinite(n) || n === Infinity;

    const entitlementRows: MetricRow[] = [
      {
        id: 'ent-events',
        label: 'Events',
        blurb: capInf(tier.events?.max)
          ? `Active now: ${summary.counts.events}. RSVPs, schedules, and logistics. No fixed cap on concurrent events on this plan.`
          : `Active now: ${summary.counts.events} of ${formatMax(tier.events?.max)}. RSVPs, schedules, and logistics.${tier.events?.previewOnly ? ' Preview tier may limit public visibility.' : ''}`,
        palette: PENDING_AIRY.sage,
        meter: null,
      },
      {
        id: 'ent-campaigns',
        label: 'Campaigns',
        blurb: tier.campaigns?.canCreate
          ? capInf(tier.campaigns?.max)
            ? `Active now: ${summary.counts.campaigns}. Fundraising campaigns with goals and tracking. No fixed cap on this plan.`
            : `Active now: ${summary.counts.campaigns} of ${formatMax(tier.campaigns?.max)}. Fundraising campaigns with goals and tracking.`
          : 'Campaigns are not enabled on this tier.',
        palette: PENDING_AIRY.sky,
      },
      {
        id: 'ent-programs',
        label: 'Programs',
        blurb: tier.programs?.canCreate
          ? capInf(tier.programs?.max)
            ? `Active now: ${summary.counts.programs}. Outcomes, beneficiaries, and assignments. No fixed cap on this plan.`
            : `Active now: ${summary.counts.programs} of ${formatMax(tier.programs?.max)}. Outcomes, beneficiaries, and assignments.`
          : 'Programs are not enabled on this tier.',
        palette: PENDING_AIRY.mint,
      },
      {
        id: 'ent-team',
        label: 'Team seats',
        blurb: capInf(tier.team?.max)
          ? `Active now: ${summary.counts.activeTeamMembers}. Role-based access for staff and admins. No fixed seat cap on this plan.`
          : `Active now: ${summary.counts.activeTeamMembers} of ${formatMax(tier.team?.max)}. Role-based access for staff and admins.`,
        palette: PENDING_AIRY.gold,
        meter:
          Number.isFinite(teamCap) && formatFiniteCap(teamCap) > 0
            ? {
                used: summary.counts.activeTeamMembers,
                cap: formatFiniteCap(teamCap),
                color: METER.storage,
              }
            : null,
        meterExpandedOnly: true,
      },
      {
        id: 'ent-phil',
        label: 'Phil AI (org)',
        blurb:
          monthlyTokenCap > 0
            ? `Org-wide assistant, shared by the team. Monthly envelope: ${formatTokenCount(monthlyTokenCap)} tokens (provider-reported).`
            : 'Org-wide assistant, shared by the team. No monthly token ceiling shown here. Org policy or provider limits may still apply.',
        palette: PENDING_AIRY.phil,
      },
      {
        id: 'ent-grants',
        label: 'Grant AI writes (org)',
        blurb: tier.grants?.canUseAIWriter
          ? capInf(grantCap)
            ? `Used this month: ${Number(usage.grant_writes_monthly) || 0}. AI-assisted grant drafting, pooled org-wide. No finite monthly cap shown for this plan.`
            : `Used this month: ${Number(usage.grant_writes_monthly) || 0} of ${formatMax(grantCap)}. AI-assisted grant drafting, pooled org-wide.`
          : 'Grant AI writes are not enabled on this tier.',
        palette: PENDING_AIRY.amber,
        meter:
          Number.isFinite(grantCap) && formatFiniteCap(grantCap) > 0
            ? {
                used: Number(usage.grant_writes_monthly) || 0,
                cap: formatFiniteCap(grantCap),
                color: METER.grants,
              }
            : null,
        meterExpandedOnly: true,
      },
    ];

    const usageRows: MetricRow[] = [
      {
        id: 'usage-phil',
        // The headline unit is CONVERSATIONS, not tokens: an admin can plan against the
        // first and not the second. The token arithmetic is unchanged and still governs
        // the meter and the cap; it moves into `notes`, which this card already renders
        // only once a row is expanded, so nothing is taken from someone who wants it.
        // See src/features/billing/philCapacityCopy.ts for what is counted vs estimated.
        label: 'Phil, this month',
        summary:
          monthlyTokenCap > 0
            ? formatConversationsRemaining({
                tokensRemaining: monthlyTokenRemaining,
                tokenCap: monthlyTokenCap,
              }) ||
              formatPercentRemainingWhole(monthlyPercentRemaining) ||
              '0% left'
            : 'No monthly cap',
        caption:
          monthlyTokenCap > 0
            ? formatCapacityDetail({ requestCount: monthlyRequestCount })
            : undefined,
        notes: [
          `${formatPercentRemainingWhole(monthlyPercentRemaining) ?? '0% left'} of this month's allowance.`,
          `${formatTokenCount(monthlyTokenUsed)} / ${formatTokenCount(monthlyTokenCap)} tokens used this month.`,
          `${formatTokenCount(promptTokens)} prompt tokens and ${formatTokenCount(completionTokens)} completion tokens recorded.`,
          `${monthlyRequestCount} Phil request${monthlyRequestCount === 1 ? '' : 's'} recorded this month.`,
        ],
        palette: PENDING_AIRY.phil,
        meter:
          monthlyTokenCap > 0
            ? { used: monthlyTokenUsed, cap: monthlyTokenCap, color: METER.phil }
            : null,
      },
      {
        id: 'usage-pdf',
        label: 'PDF exports (month)',
        summary: `${Number(usage.pdf_exports_monthly) || 0} / ${formatMax(pdfCap)}`,
        detail: 'Tracks exported PDF reports for the current billing month.',
        notes: ['Helps admins understand document/export load by the workspace.'],
        palette: PENDING_AIRY.rose,
        meter:
          Number.isFinite(pdfCap) && formatFiniteCap(pdfCap) > 0
            ? {
                used: Number(usage.pdf_exports_monthly) || 0,
                cap: formatFiniteCap(pdfCap),
                color: METER.pdf,
              }
            : null,
      },
      {
        id: 'usage-storage',
        label: 'File storage',
        summary: `${formatBytes(usage.storage_bytes)} / ${formatBytes(storageCap)}`,
        detail: 'Current workspace file storage consumption against plan storage allowance.',
        notes: ['Storage totals combine uploaded workspace assets and generated file outputs.'],
        palette: PENDING_AIRY.ocean,
        meter: { used: Number(usage.storage_bytes) || 0, cap: storageCap, color: METER.storage },
      },
    ];

    return { entitlementRows, usageRows };
  }, [summary]);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(272px, 1fr))',
        gap: '1rem',
        marginBottom: '1.25rem',
      }}
    >
      <MetricCard
        title="Plan entitlements"
        subtitle="Each row shows the feature name, a short guide below it, and your usage vs the plan where applicable."
        rows={rows.entitlementRows}
        openSection={openSection}
        onToggle={toggleSection}
      />
      <MetricCard
        title="Usage · organization totals"
        subtitle="Workspace-wide consumption and remaining Phil capacity."
        rows={rows.usageRows}
        openSection={openSection}
        onToggle={toggleSection}
      />
    </div>
  );
}
