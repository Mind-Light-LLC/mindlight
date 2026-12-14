import type { StakeholderCardDefinition } from '@api';
import {
  buildForm990PfPartXivSchedule,
  evaluateBudgetLineVarianceGuard,
} from '@api/domains/clearinghouse/foundationGmsCalculators';
import type { FoundationGmsLiveBundle } from './foundationLiveProjections';
import { formatCompactUsd, formatShortDate } from './foundationLiveProjectionCards';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import { latestIsoOrNull, latestIsoTimestamp } from './stakeholderLiveStateResolver';
import {
  buildWeekStrip,
  makeStencilNumber,
  makeStencilStatus,
  type StakeholderStencilPayload,
} from './stakeholderStencilModels';

const DISBURSED_STATUSES = new Set(['disbursed', 'reconciled']);

export function buildFoundationExtraPayload(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
  resolved: StakeholderCardResolvedData,
): { payload: StakeholderStencilPayload; syncedAtIso: string } | null {
  const baseSync = resolved.citation.syncedAtIso;
  const activeAwards = bundle.awards.filter((a) => a.status !== 'cancelled');
  const awardSync = latestIsoOrNull(activeAwards.map((a) => a.updated_at));
  const trancheSync = latestIsoOrNull(bundle.tranches.map((t) => t.updated_at));

  switch (card.key) {
    case 'fnd-clause-variance-guard': {
      const guard = evaluateBudgetLineVarianceGuard(bundle.budgetLines ?? []);
      return {
        syncedAtIso: awardSync ?? baseSync,
        payload: {
          kind: 'chart',
          headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
          line: resolved.subline,
          plot: {
            variant: 'bars',
            columns: guard.lines.slice(0, 4).map((line) => ({
              label: line.categoryLabel.slice(0, 8),
              values: [Math.round(line.variancePct), guard.thresholdPct],
            })),
            series: ['Variance %', '10% Limit'],
          },
          plotLabel: 'Budget line variance vs 10% limit',
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'fnd-wire-disbursement-log': {
      const activeTranches = bundle.tranches.filter((t) => t.status !== 'cancelled');
      const entries = activeTranches.slice(0, 4).map((t) => ({
        id: t.id,
        title: `Tranche ${t.tranche_number} (${formatCompactUsd(t.amount_cents)})`,
        date: t.scheduled_date.slice(0, 10),
        when: formatShortDate(t.scheduled_date),
        detail: DISBURSED_STATUSES.has(t.status) ? 'Settled' : 'Scheduled',
      }));
      return {
        syncedAtIso: latestIsoTimestamp(
          activeTranches.map((t) => t.updated_at),
          baseSync,
        ),
        payload: {
          kind: 'calendar',
          week: buildWeekStrip(
            activeTranches[0]?.scheduled_date ?? trancheSync ?? baseSync,
            entries,
          ),
          entries,
          zeroLine: card.emptyState.sentence,
          actionLabel: 'Open schedule',
        },
      };
    }
    case 'fnd-990pf-payout-schedule': {
      const sch = buildForm990PfPartXivSchedule({
        awards: bundle.awards,
        tranches: bundle.tranches,
        granteeProfiles: bundle.granteeProfiles,
        taxYear: bundle.taxYear ?? null,
      });
      const total = Math.max(1, sch.publicCharityCount + sch.expenditureResponsibilityCount);
      return {
        syncedAtIso: latestIsoTimestamp([trancheSync, awardSync], baseSync),
        payload: {
          kind: 'chart',
          headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
          line: resolved.subline,
          plot: {
            variant: 'donut',
            rings: [
              {
                id: 'public-charity',
                label: 'Public Charities',
                display: `${sch.publicCharityCount} grants`,
                pct: Math.round((sch.publicCharityCount / total) * 100),
              },
              {
                id: 'expenditure-resp',
                label: 'Expenditure Responsibility',
                display: `${sch.expenditureResponsibilityCount} grants`,
                pct: Math.round((sch.expenditureResponsibilityCount / total) * 100),
              },
            ],
          },
          plotLabel: 'Form 990-PF Part XIV recipient split',
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'needs-you': {
      const ready = bundle.tranches.filter((t) => t.status === 'ready_for_release');
      const open = bundle.clarificationThreads.filter(
        (t) => t.status === 'awaiting_counterparty' || t.status === 'open',
      );
      const items = [
        ...ready.map((t) => ({
          id: t.id,
          title: `Tranche ${t.tranche_number} release (${formatCompactUsd(t.amount_cents)})`,
          status: makeStencilStatus('Sign-off', 'warn'),
          iconName: 'DollarSign' as const,
        })),
        ...open.map((t) => ({
          id: t.id,
          title: t.subject,
          status: makeStencilStatus('Reply', 'warn'),
          iconName: 'MessageCircle' as const,
        })),
      ];
      return {
        syncedAtIso: latestIsoTimestamp(
          [...ready.map((t) => t.updated_at), ...open.map((t) => t.last_message_at)],
          baseSync,
        ),
        payload: {
          kind: 'actions',
          total: items.length,
          unit: items.length === 1 ? 'item awaiting' : 'items awaiting',
          items: items.slice(0, 4),
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    default:
      return null;
  }
}
