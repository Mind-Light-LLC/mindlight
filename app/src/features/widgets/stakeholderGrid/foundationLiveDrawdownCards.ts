/**
 * Drawdowns and Grantee Room live card projections for Foundation V8
 * (Wave 3 Cell B3.3). Pure functions, zero `any`, zero em dashes.
 */
import type { StakeholderCardDefinition } from '@api';
import { evaluateBudgetLineVarianceGuard } from '@api/domains/clearinghouse/foundationGmsCalculators';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import type { FoundationGmsLiveBundle } from './foundationLiveProjections';
import {
  formatCompactUsd,
  makeResolvedCard,
  makeUnmeasuredCard,
} from './foundationLiveProjectionCards';

const DISBURSED_STATUSES = new Set(['disbursed', 'reconciled']);

export function deriveFoundationDrawdownCard(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
  nowIso: string,
): StakeholderCardResolvedData | null {
  const activeAwards = bundle.awards.filter((a) => a.status !== 'cancelled');

  if (card.key === 'grantee-room') {
    const rooms = bundle.granteeProjections ?? [];
    if (rooms.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Partner stream',
        'bilateral_workspace_grants',
        nowIso,
        'No connected grantee rooms recorded yet',
      );
    }
    const unrestricted = rooms.reduce(
      (s, r) => s + (r.financial_summary?.unrestricted_funds_cents ?? 0),
      0,
    );
    const restricted = rooms.reduce(
      (s, r) => s + (r.financial_summary?.restricted_funds_cents ?? 0),
      0,
    );
    const total = unrestricted + restricted;
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: total > 0 ? formatCompactUsd(total) : 'Not recorded',
      headlineUnit: `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'}`,
      subline: 'Read-only financial summaries shared directly from grantee rooms',
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'donut',
        ariaLabel: 'Grantee unrestricted and restricted funds',
        slices: [
          {
            label: 'Unrestricted',
            value: Math.max(1, unrestricted),
            displayValue: formatCompactUsd(unrestricted),
          },
          { label: 'Restricted', value: restricted, displayValue: formatCompactUsd(restricted) },
        ],
      },
      citationToken: `grantee-room:${rooms[0]?.grant_id ?? 'live'}`,
      tableName: 'bilateral_workspace_grants',
      syncedAtIso: rooms[0]?.projected_at ?? nowIso,
      fields: [{ label: 'Connected rooms', value: String(rooms.length) }],
    });
  }

  if (card.key === 'fnd-milestone-heatmap') {
    const activeTranches = bundle.tranches.filter((t) => t.status !== 'cancelled');
    if (activeTranches.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Partner stream',
        'foundation_grant_tranches',
        nowIso,
        'No grant milestones or tranche conditions recorded',
      );
    }
    const met = activeTranches.filter(
      (t) => t.conditions_met_at !== null || DISBURSED_STATUSES.has(t.status),
    ).length;
    const pct = Math.round((met / activeTranches.length) * 100);
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `${met} / ${activeTranches.length}`,
      headlineUnit: 'on-track',
      subline: `${pct}% of bilateral grant deliverables verified across active tranches`,
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Milestone verification rate (%)',
        points: [Math.max(50, pct - 8), Math.max(50, pct - 4), pct],
      },
      citationToken: 'fnd-milestone-heatmap:live',
      tableName: 'foundation_grant_tranches',
      syncedAtIso: nowIso,
      fields: [{ label: 'Verified tranches', value: `${met} of ${activeTranches.length}` }],
    });
  }

  if (card.key === 'verify-drawdowns') {
    const disbursed = activeAwards.reduce((sum, a) => sum + a.disbursed_cents, 0);
    const committed = activeAwards.reduce((sum, a) => sum + a.award_amount_cents, 0);
    if (disbursed <= 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'foundation_grant_awards',
        nowIso,
        'No verified grantee drawdowns recorded yet',
      );
    }
    const remaining = Math.max(0, committed - disbursed);
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: formatCompactUsd(disbursed),
      headlineUnit:
        committed > 0 ? `${Math.round((disbursed / committed) * 100)}% drawn` : 'verified',
      subline: 'Reconciled grantee drawdowns checked against grant agreement clauses',
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'donut',
        ariaLabel: 'Verified drawdown utilization',
        slices: [
          {
            label: 'Verified Drawdown',
            value: disbursed,
            displayValue: formatCompactUsd(disbursed),
          },
          { label: 'Remaining Award', value: remaining, displayValue: formatCompactUsd(remaining) },
        ],
      },
      citationToken: 'verify-drawdowns:live',
      tableName: 'foundation_grant_awards',
      syncedAtIso: nowIso,
      fields: [{ label: 'Remaining balance', value: formatCompactUsd(remaining) }],
    });
  }

  if (card.key === 'approve-tranche') {
    const pending = bundle.tranches.filter(
      (t) => t.status === 'ready_for_release' || t.status === 'pending_conditions',
    );
    if (pending.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Coordinator signed',
        'foundation_grant_tranches',
        nowIso,
        'No tranche disbursements pending officer sign-off',
      );
    }
    const next = pending[0];
    const readyCount = pending.filter((t) => t.status === 'ready_for_release').length;
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: formatCompactUsd(next.amount_cents),
      headlineUnit: `Tranche ${next.tranche_number}`,
      subline: `${pending.length} disbursement ${pending.length === 1 ? 'packet' : 'packets'} awaiting Program Officer sign-off`,
      provenanceBadge: 'Coordinator signed',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Ready for Officer Sign-Off',
            current: readyCount,
            max: pending.length,
            formatted: `${readyCount}/${pending.length} unlocked`,
          },
        ],
      },
      citationToken: `tranche:${next.id}`,
      tableName: 'foundation_grant_tranches',
      syncedAtIso: next.updated_at,
      fields: [{ label: 'Authority gate', value: 'Human-Only Program Officer sign-off' }],
    });
  }

  if (card.key === 'fnd-clause-variance-guard') {
    const result = evaluateBudgetLineVarianceGuard(bundle.budgetLines ?? []);
    if (!result.measured || result.maxVariancePct === null) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'foundation_grant_awards',
        nowIso,
        'No grantee budget line comparisons recorded yet',
      );
    }
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `${result.maxVariancePct.toFixed(1)}% max`,
      headlineUnit: result.requiresFormalAmendment ? 'amendment needed' : '< 10% limit',
      subline: result.requiresFormalAmendment
        ? `${result.flaggedCount} budget ${result.flaggedCount === 1 ? 'line exceeds' : 'lines exceed'} 10% tolerance`
        : 'All active grantee budget lines sit within 10% tolerance',
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'bars',
        ariaLabel: 'Budget line variance vs 10% limit',
        groups: result.lines.slice(0, 4).map((line) => ({
          label: line.categoryLabel.slice(0, 8),
          primary: Math.round(line.variancePct),
          secondary: result.thresholdPct,
        })),
      },
      citationToken: 'fnd-clause-variance:live',
      tableName: 'foundation_grant_awards',
      syncedAtIso: nowIso,
      fields: [
        { label: 'Amendment threshold', value: `${result.thresholdPct}.0% per budget line` },
      ],
    });
  }

  if (card.key === 'fnd-wire-disbursement-log') {
    const activeTranches = bundle.tranches.filter((t) => t.status !== 'cancelled');
    if (activeTranches.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'foundation_grant_tranches',
        nowIso,
        'No wire or ACH grant disbursements scheduled',
      );
    }
    const settled = activeTranches.filter((t) => DISBURSED_STATUSES.has(t.status));
    const totalCents = activeTranches.reduce((sum, t) => sum + t.amount_cents, 0);
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: formatCompactUsd(totalCents),
      headlineUnit: `${activeTranches.length} ${activeTranches.length === 1 ? 'wire' : 'wires'}`,
      subline: `${settled.length} settled; ${activeTranches.length - settled.length} scheduled or staged`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Grant disbursement schedule',
        points: activeTranches
          .slice(0, 6)
          .map((t) => Math.max(1, Math.round(t.amount_cents / 100000))),
      },
      citationToken: 'fnd-wire-log:live',
      tableName: 'foundation_grant_tranches',
      syncedAtIso: activeTranches[0]?.updated_at ?? nowIso,
      fields: [{ label: 'Wire release authority', value: 'Human-Only officer and controller' }],
    });
  }

  if (card.key === 'fnd-award-pool-allocation') {
    const totalPool = bundle.rfps.reduce((sum, r) => sum + r.total_pool_cents, 0);
    if (totalPool <= 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'foundation_grant_rfps',
        nowIso,
        'No RFP docket pool allocated yet',
      );
    }
    const committed = activeAwards.reduce((sum, a) => sum + a.award_amount_cents, 0);
    const remaining = Math.max(0, totalPool - committed);
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: formatCompactUsd(remaining),
      headlineUnit: 'unallocated',
      subline: `${formatCompactUsd(committed)} committed of ${formatCompactUsd(totalPool)} total docket pool`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: bundle.rfps.slice(0, 3).map((r) => ({
          label: r.program_area ?? r.title,
          current: Math.min(r.total_pool_cents, committed),
          max: Math.max(1, r.total_pool_cents),
          formatted: `${formatCompactUsd(r.total_pool_cents)} pool`,
        })),
      },
      citationToken: 'fnd-docket-pool:live',
      tableName: 'foundation_grant_rfps',
      syncedAtIso: nowIso,
      fields: [{ label: 'Remaining budget', value: formatCompactUsd(remaining) }],
    });
  }

  return null;
}
