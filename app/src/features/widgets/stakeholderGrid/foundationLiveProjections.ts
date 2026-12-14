/**
 * Live `StakeholderCardResolvedData` projections for all Foundation V8 cards
 * in `FOUNDATION_CATALOG_ENTRY` (Wave 3 Cell B3.3).
 * Uses human-readable provenance labels, zero SQL slugs, `tabular-nums`,
 * and `"Not recorded"` when unmeasured. Zero `any`, zero em dashes.
 */
import type { FoundationGrantRfp, GranteeRoomProjection, StakeholderCardDefinition } from '@api';
import { FOUNDATION_CATALOG_ENTRY } from '@api/domains/stakeholderWorkspaces/stakeholderCardKindsFoundation';
import { calculateQualifyingPayoutPace } from '@api/domains/clearinghouse/foundationGmsCalculators';
import type {
  BilateralClarificationThread,
  BudgetLineItemInput,
  FoundationAdvisedFund,
  FoundationApplicationReview,
  FoundationGrantAward,
  FoundationGrantTranche,
  FoundationRfpSubmission,
  FoundationSiteVisit,
  GranteeTaxProfile,
} from '@api/domains/clearinghouse/foundationGmsTypes';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import {
  FOUNDATION_TABULAR_NUMS_STYLE,
  deriveFoundationComplianceAndVisitCard,
  formatCompactUsd,
  makeResolvedCard,
  makeUnmeasuredCard,
} from './foundationLiveProjectionCards';
import { deriveFoundationDrawdownCard } from './foundationLiveDrawdownCards';
import { deriveFoundationImpactAndReportCard } from './foundationLiveImpactCards';
import { enrichFoundationLiveCard } from './stakeholderLiveFoundationStencils';
import { resolveFoundationEmptyState } from './stakeholderLiveStateResolver';

export { FOUNDATION_TABULAR_NUMS_STYLE };

export interface FoundationGmsLiveBundle {
  rfps: readonly FoundationGrantRfp[];
  submissions: readonly FoundationRfpSubmission[];
  reviews: readonly FoundationApplicationReview[];
  advisedFunds: readonly FoundationAdvisedFund[];
  awards: readonly FoundationGrantAward[];
  tranches: readonly FoundationGrantTranche[];
  siteVisits: readonly FoundationSiteVisit[];
  clarificationThreads: readonly BilateralClarificationThread[];
  granteeProjections?: readonly GranteeRoomProjection[];
  granteeProfiles?: Readonly<Record<string, GranteeTaxProfile>>;
  averageNetInvestmentAssetsCents?: number;
  budgetLines?: readonly BudgetLineItemInput[];
  householdsServed?: number | null;
  verifiedStandingCount?: number | null;
  form990CurrentCount?: number | null;
  pub78CertificateCount?: number | null;
  zeroPiiCleanRoomCount?: number | null;
  taxYear?: number | null;
  nowIso?: string;
}

export const EMPTY_FOUNDATION_GMS_BUNDLE: FoundationGmsLiveBundle = {
  rfps: [],
  submissions: [],
  reviews: [],
  advisedFunds: [],
  awards: [],
  tranches: [],
  siteVisits: [],
  clarificationThreads: [],
  granteeProjections: [],
};

export function deriveFoundationLiveCardData(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
): StakeholderCardResolvedData {
  const raw = deriveFoundationLiveCardDataCore(card, bundle);
  return raw.isEmpty
    ? resolveFoundationEmptyState(card, bundle, raw)
    : enrichFoundationLiveCard(card, bundle, raw);
}

function deriveFoundationLiveCardDataCore(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
): StakeholderCardResolvedData {
  const nowIso = bundle.nowIso ?? '';
  const activeAwards = bundle.awards.filter((a) => a.status !== 'cancelled');

  if (card.key === 'portfolio-overview') {
    if (activeAwards.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Partner stream',
        'foundation_grant_awards',
        nowIso,
        'No active bilateral grant awards recorded yet',
      );
    }
    const committed = activeAwards.reduce((sum, a) => sum + a.award_amount_cents, 0);
    const grantees = new Set(activeAwards.map((a) => a.nonprofit_id)).size;
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: formatCompactUsd(committed),
      headlineUnit: `${grantees} ${grantees === 1 ? 'grantee' : 'grantees'}`,
      subline: `${activeAwards.length} active bilateral ${activeAwards.length === 1 ? 'award' : 'awards'} tracked live`,
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'bars',
        ariaLabel: 'Award disbursement progress by grant (%)',
        groups: activeAwards.slice(0, 4).map((a, idx) => {
          const pct =
            a.award_amount_cents > 0
              ? Math.min(100, Math.round((a.disbursed_cents / a.award_amount_cents) * 100))
              : 0;
          const profile = bundle.granteeProfiles?.[a.nonprofit_id];
          const label = (profile?.legalName ?? a.award_title).slice(0, 8) || `Grant ${idx + 1}`;
          return { label, primary: pct, secondary: 100 };
        }),
      },
      citationToken: `fnd-portfolio:${activeAwards[0]?.id ?? 'live'}`,
      tableName: 'foundation_grant_awards',
      syncedAtIso: activeAwards[0]?.updated_at ?? nowIso,
      fields: [{ label: 'Active grantees', value: `${grantees} organizations` }],
    });
  }

  if (card.key === 'fnd-payout-pace') {
    const pace = calculateQualifyingPayoutPace({
      averageNetInvestmentAssetsCents: bundle.averageNetInvestmentAssetsCents ?? 0,
      awards: bundle.awards,
      tranches: bundle.tranches,
      advisedFunds: bundle.advisedFunds,
    });
    if (!pace.measured || pace.effectivePayoutRatePct === null) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'foundation_grant_tranches',
        nowIso,
        'Investment asset base not yet recorded for 5% payout calculation',
      );
    }
    const statusText =
      pace.status === 'ahead'
        ? 'Exceeds IRS 5.0% minimum qualifying distribution target'
        : pace.status === 'on_track'
          ? 'On track to meet IRS 5.0% minimum qualifying distribution target'
          : 'Below IRS 5.0% qualifying payout pace; schedule remaining tranches';
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `${pace.effectivePayoutRatePct.toFixed(1)}%`,
      headlineUnit: `${formatCompactUsd(pace.qualifyingTotalCents)} / ${formatCompactUsd(pace.requiredFloorCents)}`,
      subline: statusText,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'donut',
        ariaLabel: 'Qualifying payout pace',
        slices: [
          {
            label: 'Disbursed YTD',
            value: Math.max(1, pace.disbursedCents),
            displayValue: formatCompactUsd(pace.disbursedCents),
          },
          {
            label: 'Scheduled',
            value: pace.scheduledCents,
            displayValue: formatCompactUsd(pace.scheduledCents),
          },
        ],
      },
      citationToken: 'fnd-payout-pace:live',
      tableName: 'foundation_grant_tranches',
      syncedAtIso: nowIso,
      fields: [
        {
          label: 'IRS 5% floor',
          value: `${formatCompactUsd(pace.requiredFloorCents)} (${pace.floorCoveragePct ?? 0}% covered)`,
        },
      ],
    });
  }

  if (card.key === 'rfp-list') {
    const published = bundle.rfps.filter((r) => r.status !== 'closed');
    if (published.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'foundation_grant_rfps',
        nowIso,
        'No open calls published',
      );
    }
    const pool = published.reduce((sum, r) => sum + r.total_pool_cents, 0);
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: formatCompactUsd(pool),
      headlineUnit: `${published.length} open`,
      subline: published[0]?.title ?? 'Published foundation calls',
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'bars',
        ariaLabel: 'Open call award pools',
        groups: published.slice(0, 4).map((r, i) => ({
          label: r.program_area?.slice(0, 8) || `Call ${i + 1}`,
          primary: Math.max(1, Math.round(r.total_pool_cents / 100)),
          secondary: Math.max(1, Math.round(r.max_award_cents / 100)),
        })),
      },
      citationToken: `rfp:${published[0]?.id ?? 'live'}`,
      tableName: 'foundation_grant_rfps',
      syncedAtIso: published[0]?.updated_at ?? nowIso,
      fields: [{ label: 'Total open pool', value: formatCompactUsd(pool) }],
    });
  }

  if (card.key === 'fnd-applicant-fit-queue') {
    const submitted = bundle.submissions.filter(
      (s) => s.status !== 'draft' && s.status !== 'withdrawn',
    );
    if (submitted.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Partner stream',
        'foundation_rfp_submissions',
        nowIso,
        'No submitted applications in review queue',
      );
    }
    const scored = bundle.reviews.filter((r) => r.overall_score !== null);
    const avgScore =
      scored.length > 0
        ? Math.round(scored.reduce((s, r) => s + (r.overall_score ?? 0), 0) / scored.length)
        : null;
    const highFit = scored.filter((r) => (r.overall_score ?? 0) >= 85).length;
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `${submitted.length} ${submitted.length === 1 ? 'LOI' : 'LOIs'}`,
      headlineUnit: avgScore !== null ? `${avgScore}% avg fit` : 'Not recorded',
      subline: `${scored.length} rubric evaluations completed across active cycle`,
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'bars',
        ariaLabel: 'Applicant rubric fit tiers',
        groups: [
          { label: '85%+ Fit', primary: highFit, secondary: Math.max(1, submitted.length) },
          {
            label: 'Under 85%',
            primary: scored.length - highFit,
            secondary: Math.max(1, submitted.length),
          },
        ],
      },
      citationToken: `fnd-loi-queue:${submitted[0]?.id ?? 'live'}`,
      tableName: 'foundation_rfp_submissions',
      syncedAtIso: submitted[0]?.updated_at ?? nowIso,
      fields: [{ label: 'Scored reviews', value: String(scored.length) }],
    });
  }

  const drawdown = deriveFoundationDrawdownCard(card, bundle, nowIso);
  if (drawdown) return drawdown;

  const impactOrReport = deriveFoundationImpactAndReportCard(card, bundle, nowIso);
  if (impactOrReport) return impactOrReport;

  const complianceOrVisit = deriveFoundationComplianceAndVisitCard(card, bundle, nowIso);
  if (complianceOrVisit) return complianceOrVisit;

  return makeUnmeasuredCard(
    card,
    'Workspace record',
    card.lineage.tables[0] ?? 'stakeholder_principals',
    nowIso,
  );
}

export function deriveAllFoundationLiveCardData(
  bundle: FoundationGmsLiveBundle,
): Readonly<Record<string, StakeholderCardResolvedData>> {
  const result: Record<string, StakeholderCardResolvedData> = {};
  const rooms = [...FOUNDATION_CATALOG_ENTRY.primaryRooms, ...FOUNDATION_CATALOG_ENTRY.moreRooms];
  for (const room of rooms) {
    for (const card of room.cards) {
      result[card.key] = deriveFoundationLiveCardData(card, bundle);
    }
  }
  return result;
}
