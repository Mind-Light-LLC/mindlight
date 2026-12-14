/**
 * Enriches live Foundation GMS projections (Home, Open calls, Grantee rooms, Drawdowns)
 * and delegates secondary Foundation rooms to `stakeholderLiveFoundationMoreStencils.ts`.
 * Zero `any`, zero em dashes, zero personal names in chart/pipeline/byStatus labels.
 */
import type { StakeholderCardDefinition } from '@api';
import { calculateQualifyingPayoutPace } from '@api/domains/clearinghouse/foundationGmsCalculators';
import type { FoundationGmsLiveBundle } from './foundationLiveProjections';
import { formatCompactUsd } from './foundationLiveProjectionCards';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import { buildFoundationExtraPayload } from './stakeholderLiveFoundationExtraStencils';
import { buildFoundationMorePayloadAndSync } from './stakeholderLiveFoundationMoreStencils';
import { latestIsoOrNull, latestIsoTimestamp } from './stakeholderLiveStateResolver';
import {
  makeStencilNumber,
  makeStencilStatus,
  type StakeholderStencilPayload,
} from './stakeholderStencilModels';

const DISBURSED_STATUSES = new Set(['disbursed', 'reconciled']);

function buildPrimaryFoundationPayload(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
  resolved: StakeholderCardResolvedData,
): { payload: StakeholderStencilPayload; syncedAtIso: string } | null {
  const baseSync = resolved.citation.syncedAtIso;
  const activeAwards = bundle.awards.filter((a) => a.status !== 'cancelled');
  const awardSync = latestIsoOrNull(activeAwards.map((a) => a.updated_at));
  const trancheSync = latestIsoOrNull(bundle.tranches.map((t) => t.updated_at));
  const roomSync = latestIsoOrNull((bundle.granteeProjections ?? []).map((g) => g.projected_at));
  const advisedFundSync = latestIsoOrNull(bundle.advisedFunds.map((f) => f.updated_at));

  switch (card.key) {
    case 'portfolio-overview':
      return {
        syncedAtIso: awardSync ?? baseSync,
        payload: {
          kind: 'chart',
          headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
          line: resolved.subline,
          plot: {
            variant: 'bars',
            columns: activeAwards.slice(0, 4).map((a, idx) => {
              const pct =
                a.award_amount_cents > 0
                  ? Math.min(100, Math.round((a.disbursed_cents / a.award_amount_cents) * 100))
                  : 0;
              const profile = bundle.granteeProfiles?.[a.nonprofit_id];
              const label = (profile?.legalName ?? a.award_title).slice(0, 8) || `Grant ${idx + 1}`;
              return { label, values: [pct, 100] };
            }),
            series: ['Disbursed %', 'Committed'],
          },
          plotLabel: 'Award disbursement progress by grant (%)',
          zeroLine: card.emptyState.sentence,
        },
      };
    case 'fnd-payout-pace': {
      const pace = calculateQualifyingPayoutPace({
        averageNetInvestmentAssetsCents: bundle.averageNetInvestmentAssetsCents ?? 0,
        awards: bundle.awards,
        tranches: bundle.tranches,
        advisedFunds: bundle.advisedFunds,
      });
      return {
        syncedAtIso: latestIsoTimestamp([awardSync, trancheSync, advisedFundSync], baseSync),
        payload: {
          kind: 'goal',
          value: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
          target: `5.0% floor (${formatCompactUsd(pace.requiredFloorCents)})`,
          pct: pace.floorCoveragePct ?? 0,
          line: resolved.subline,
          status: makeStencilStatus(
            pace.status === 'ahead' ? 'Ahead' : pace.status === 'on_track' ? 'On track' : 'Watch',
            pace.status === 'behind' ? 'warn' : 'ok',
          ),
        },
      };
    }
    case 'rfp-list': {
      const openRfps = bundle.rfps.filter((r) => r.status === 'open');
      const reviewRfps = bundle.rfps.filter(
        (r) => r.status === 'reviewing' || r.status === 'draft',
      );
      const closedRfps = bundle.rfps.filter((r) => r.status === 'closed' || r.status === 'awarded');
      const openPool = openRfps.reduce((s, r) => s + r.total_pool_cents, 0);
      return {
        syncedAtIso: latestIsoTimestamp(
          bundle.rfps.map((r) => r.updated_at),
          baseSync,
        ),
        payload: {
          kind: 'pipeline',
          stages: [
            {
              id: 'open',
              label: 'Open',
              count: openRfps.length,
              amount: formatCompactUsd(openPool),
            },
            { id: 'review', label: 'Reviewing', count: reviewRfps.length },
            { id: 'closed', label: 'Awarded', count: closedRfps.length },
          ],
          line: resolved.subline,
          zeroLine: card.emptyState.sentence,
          actionLabel: 'Open calls',
        },
      };
    }
    case 'fnd-applicant-fit-queue': {
      const submitted = bundle.submissions.filter(
        (s) => s.status !== 'draft' && s.status !== 'withdrawn',
      );
      return {
        syncedAtIso: latestIsoTimestamp(
          [...submitted.map((s) => s.updated_at), ...bundle.reviews.map((r) => r.updated_at)],
          baseSync,
        ),
        payload: {
          kind: 'actions',
          total: submitted.length,
          unit: submitted.length === 1 ? 'LOI in review' : 'LOIs in review',
          items: submitted.slice(0, 4).map((s) => {
            const score = bundle.reviews.find((r) => r.submission_id === s.id)?.overall_score;
            return {
              id: s.id,
              title: s.submission_title,
              detail: s.program_area ?? 'Program docket',
              status: makeStencilStatus(
                score !== null && score !== undefined ? `${score}% fit` : 'Screened',
                'ok',
              ),
              iconName: 'ShieldCheck',
            };
          }),
          zeroLine: card.emptyState.sentence,
          actionLabel: 'Screen queue',
        },
      };
    }
    case 'fnd-award-pool-allocation': {
      const committed = activeAwards.reduce((sum, a) => sum + a.award_amount_cents, 0);
      return {
        syncedAtIso: latestIsoTimestamp(
          [...bundle.rfps.map((r) => r.updated_at), awardSync],
          baseSync,
        ),
        payload: {
          kind: 'chart',
          headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
          line: resolved.subline,
          plot: {
            variant: 'meters',
            rows: bundle.rfps.slice(0, 4).map((r) => ({
              id: r.id,
              label: r.program_area ?? r.title,
              display: `${formatCompactUsd(r.total_pool_cents)} pool`,
              value: Math.min(r.total_pool_cents, committed),
              max: Math.max(1, r.total_pool_cents),
            })),
          },
          plotLabel: 'Unallocated docket pool by area',
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'grantee-room': {
      const rooms = bundle.granteeProjections ?? [];
      return {
        syncedAtIso: roomSync ?? baseSync,
        payload: {
          kind: 'roster',
          total: rooms.length,
          unit: rooms.length === 1 ? 'grantee room' : 'grantee rooms',
          members: rooms.slice(0, 5).map((r) => ({
            id: r.grant_id,
            title: r.financial_summary?.nonprofit_name ?? 'Connected grantee',
            detail: `${r.assertions.length} assertions · FY${r.financial_summary?.fiscal_year ?? 2026}`,
            kind: 'organization',
            status: makeStencilStatus('Connected', 'ok'),
          })),
          byStatus: [{ label: 'Connected', tone: 'ok', count: rooms.length }],
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'fnd-milestone-heatmap': {
      const activeTranches = bundle.tranches.filter((t) => t.status !== 'cancelled');
      const met = activeTranches.filter(
        (t) => t.conditions_met_at !== null || DISBURSED_STATUSES.has(t.status),
      ).length;
      return {
        syncedAtIso: latestIsoTimestamp(
          activeTranches.map((t) => t.updated_at),
          baseSync,
        ),
        payload: {
          kind: 'pipeline',
          stages: [
            { id: 'verified', label: 'Verified', count: met },
            { id: 'in-progress', label: 'In progress', count: activeTranches.length - met },
          ],
          line: resolved.subline,
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'verify-drawdowns':
      return {
        syncedAtIso: awardSync ?? baseSync,
        payload: {
          kind: 'chart',
          headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
          line: resolved.subline,
          plot: {
            variant: 'meters',
            rows: activeAwards.slice(0, 4).map((a) => ({
              id: a.id,
              label: a.award_title,
              display: `${formatCompactUsd(a.disbursed_cents)} / ${formatCompactUsd(a.award_amount_cents)}`,
              value: a.disbursed_cents,
              max: Math.max(1, a.award_amount_cents),
            })),
          },
          plotLabel: 'Verified drawdown utilization',
          zeroLine: card.emptyState.sentence,
        },
      };
    case 'approve-tranche': {
      const pending = bundle.tranches.filter(
        (t) => t.status === 'ready_for_release' || t.status === 'pending_conditions',
      );
      return {
        syncedAtIso: latestIsoTimestamp(
          pending.map((t) => t.updated_at),
          trancheSync ?? baseSync,
        ),
        payload: {
          kind: 'actions',
          total: pending.length,
          unit: pending.length === 1 ? 'tranche pending' : 'tranches pending',
          items: pending.slice(0, 4).map((t) => ({
            id: t.id,
            title: `Tranche ${t.tranche_number} release (${formatCompactUsd(t.amount_cents)})`,
            detail:
              typeof t.release_conditions[0] === 'string'
                ? t.release_conditions[0]
                : 'Milestone gate verified',
            status: makeStencilStatus(
              t.status === 'ready_for_release' ? 'Ready' : 'Conditions',
              t.status === 'ready_for_release' ? 'warn' : 'quiet',
            ),
            iconName: 'DollarSign',
          })),
          zeroLine: card.emptyState.sentence,
          actionLabel: 'Review tranche',
        },
      };
    }
    default:
      return null;
  }
}

export function enrichFoundationLiveCard(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
  resolved: StakeholderCardResolvedData,
): StakeholderCardResolvedData {
  if (resolved.isEmpty) return resolved;
  const built =
    buildPrimaryFoundationPayload(card, bundle, resolved) ??
    buildFoundationExtraPayload(card, bundle, resolved) ??
    buildFoundationMorePayloadAndSync(card, bundle, resolved);
  if (!built) return resolved;
  return {
    ...resolved,
    stencilPayload: built.payload,
    citation: { ...resolved.citation, syncedAtIso: built.syncedAtIso },
  };
}
