import type { StakeholderCardDefinition } from '@api';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import type { StakeholderRecordRow, StakeholderRecordStatus } from './stakeholderRecordRows';

const formatUsd = (cents: number): string => `$${Math.round(cents / 100).toLocaleString('en-US')}`;

function formatHumanDate(iso: string | null | undefined): string {
  if (!iso) return 'Not recorded';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Recent';
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function appendFallbackChartAndOverlayRows(
  rows: StakeholderRecordRow[],
  card: StakeholderCardDefinition,
  data: StakeholderCardResolvedData,
  ctx: {
    updatedAt: string;
    sourceLabel: string;
    orgName: string;
    baseFields: ReadonlyArray<{ label: string; value: string }>;
  },
): void {
  const { updatedAt, sourceLabel, orgName, baseFields } = ctx;

  if (!data.stencilPayload && data.chart?.kind === 'allocation') {
    data.chart.items.forEach((item, index) => {
      const hold = data.stagedShiftHold;
      const status: StakeholderRecordStatus =
        hold && hold.status === 'staged' ? 'Staged' : 'Verified';
      rows.push({
        id: `${card.key}-alloc-${index}`,
        title: item.label,
        category: card.title,
        status,
        amountDisplay: item.formatted,
        updatedAt,
        sourceLabel,
        provenanceSummary: `${sourceLabel} for ${orgName}. Verified on ${updatedAt}.`,
        filterTokens: [`alloc-${index}`],
        detailFields: [
          { label: 'Allocation', value: `${item.current} of ${item.max}` },
          ...baseFields,
        ],
      });
    });
  } else if (!data.stencilPayload && data.chart?.kind === 'donut') {
    data.chart.slices.forEach((slice, index) => {
      rows.push({
        id: `${card.key}-slice-${index}`,
        title: slice.label,
        category: card.title,
        status: 'Verified',
        amountDisplay: slice.displayValue,
        updatedAt,
        sourceLabel,
        provenanceSummary: `${sourceLabel} for ${orgName}. Verified on ${updatedAt}.`,
        filterTokens: [`slice-${index}`],
        detailFields: [{ label: 'Segment', value: slice.label }, ...baseFields],
      });
    });
  } else if (!data.stencilPayload && data.chart?.kind === 'bars') {
    data.chart.groups.forEach((group, index) => {
      rows.push({
        id: `${card.key}-bar-${index}`,
        title: group.label,
        category: card.title,
        status: 'Verified',
        amountDisplay: `$${group.primary.toLocaleString('en-US')}`,
        updatedAt,
        sourceLabel,
        provenanceSummary: `${sourceLabel} for ${orgName}. Verified on ${updatedAt}.`,
        filterTokens: [group.label, `bar-${index}`],
        detailFields: [
          { label: 'Primary value', value: `$${group.primary.toLocaleString('en-US')}` },
          ...baseFields,
        ],
      });
    });
  }

  if (data.stagedShiftHold && !rows.some((r) => r.title === data.stagedShiftHold?.shift_title)) {
    const hold = data.stagedShiftHold;
    rows.push({
      id: `${card.key}-hold-${hold.id}`,
      title: hold.shift_title,
      category: 'Volunteer shift hold',
      status: hold.status === 'staged' ? 'Staged' : 'Verified',
      amountDisplay: formatUsd(hold.staged_grant_cents),
      updatedAt: formatHumanDate(hold.updated_at),
      sourceLabel,
      provenanceSummary: `${sourceLabel} for ${orgName}. ${hold.spots_held} volunteer spots staged with statutory verification.`,
      detailFields: [
        { label: 'Spots held', value: String(hold.spots_held) },
        { label: 'Match grant', value: formatUsd(hold.staged_grant_cents) },
      ],
    });
  }

  if (data.activePassAllowance) {
    const pass = data.activePassAllowance;
    rows.push({
      id: `${card.key}-pass-allowance`,
      title: 'Household allowance balance',
      category: 'Benefit pass',
      status: pass.pass_status === 'active' ? 'Active' : 'Not recorded',
      amountDisplay: formatUsd(pass.remaining_cents),
      updatedAt,
      sourceLabel,
      provenanceSummary: `${sourceLabel} for ${orgName}. Private household pass balance.`,
      detailFields: [
        { label: 'Allowed categories', value: pass.allowed_mcc_categories.join(', ') },
        { label: 'Remaining balance', value: formatUsd(pass.remaining_cents) },
      ],
    });
  }
}
