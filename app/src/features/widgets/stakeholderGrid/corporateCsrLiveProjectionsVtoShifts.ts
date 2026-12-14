/**
 * Live card projections for Corporate CSR Team Shifts room (4 cards):
 * corp-vto-allowance, corp-upcoming-rosters, corp-waiver-readiness, shift-holds.
 * Zero `any`, zero em dashes, zero raw SQL slugs.
 */
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import {
  buildLiveCard,
  buildUnmeasuredCard,
  pct,
  usd,
  usdCompact,
  type CorporateCsrLiveDataset,
} from './corporateCsrLiveProjectionHelpers';

export function deriveTeamShiftsCard(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  nowIso: string,
): StakeholderCardResolvedData | null {
  const { employees, payoutBatches, volunteerLogs, shiftHolds } = ds;
  const activeEmployees = employees.filter((e) => e.is_active);
  const stagedHold = shiftHolds.find((h) => h.status === 'staged') ?? shiftHolds[0] ?? null;

  if (cardKey === 'corp-payout-batches') {
    if (payoutBatches.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Treasury Payout Batches',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'Treasury disbursement batches',
      });
    }
    const latest = payoutBatches[0];
    const settledCount = payoutBatches.filter((b) => b.status === 'settled').length;
    return buildLiveCard({
      headlineValue: usd(latest.total_match_cents),
      headlineUnit: latest.batch_label,
      subline: `${settledCount} settled batches; ${latest.charity_count} charities in latest batch`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Monthly treasury batch payouts',
        points: payoutBatches
          .slice(0, 6)
          .reverse()
          .map((b) => Math.round(b.total_match_cents / 100)),
      },
      citationToken: `csr-payout-batch:${latest.id}`,
      ledgerLabel: 'Treasury Payout Batches',
      syncedAtIso: latest.updated_at || nowIso,
      fields: [{ label: 'Human-Only gate', value: 'Controller sign-off required for ACH' }],
    });
  }

  if (cardKey === 'corp-department-matching') {
    if (activeEmployees.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Department Matching Ledger',
        provenanceBadge: 'Workspace record',
        syncedAtIso: nowIso,
        metricLabel: 'Department matching totals',
      });
    }
    const byDept = new Map<string, { cents: number; count: number }>();
    for (const emp of activeEmployees) {
      const cur = byDept.get(emp.department) ?? { cents: 0, count: 0 };
      cur.cents += emp.matched_ytd_cents;
      cur.count += 1;
      byDept.set(emp.department, cur);
    }
    const sorted = [...byDept.entries()].sort((a, b) => b[1].cents - a[1].cents);
    return buildLiveCard({
      headlineValue: `${sorted.length} ${sorted.length === 1 ? 'dept' : 'depts'}`,
      headlineUnit: `${sorted[0]?.[0] ?? 'Team'} leads`,
      subline: sorted
        .slice(0, 4)
        .map(([dept, v]) => `${dept} ${usdCompact(v.cents)}`)
        .join(' · '),
      provenanceBadge: 'Workspace record',
      chart: {
        kind: 'bars',
        ariaLabel: 'Matched giving by department',
        groups: sorted.slice(0, 4).map(([dept, v]) => ({
          label: dept.slice(0, 6),
          primary: Math.max(1, Math.round(v.cents / 100000)),
          secondary: v.count,
        })),
      },
      citationToken: `csr-departments:fy${ds.fiscalYear}`,
      ledgerLabel: 'Department Matching Ledger',
      syncedAtIso: nowIso,
      fields: [{ label: 'Leading department', value: sorted[0]?.[0] ?? 'Not recorded' }],
    });
  }

  if (cardKey === 'corp-vto-allowance') {
    const totalAllowance = activeEmployees.reduce((s, e) => s + e.vto_allowance_hours, 0);
    const totalClaimed = volunteerLogs.reduce((s, v) => s + v.vto_hours_claimed, 0);
    if (totalAllowance <= 0 && totalClaimed <= 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Volunteer Time Off Ledger',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'VTO hours bank',
      });
    }
    const remaining = Math.max(0, totalAllowance - totalClaimed);
    return buildLiveCard({
      headlineValue: `${Math.round(totalClaimed)} hrs`,
      headlineUnit: `of ${Math.round(totalAllowance)} pledge`,
      subline: `${pct(totalClaimed, Math.max(1, totalAllowance))} of annual company VTO allowance claimed`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'donut',
        ariaLabel: 'VTO hours claimed vs remaining pledge',
        slices: [
          {
            label: 'Verified VTO Hours',
            value: totalClaimed,
            displayValue: `${Math.round(totalClaimed)} hrs`,
          },
          {
            label: 'Remaining Pledge',
            value: remaining,
            displayValue: `${Math.round(remaining)} hrs`,
          },
        ],
      },
      citationToken: `csr-vto-bank:fy${ds.fiscalYear}`,
      ledgerLabel: 'Volunteer Time Off Ledger',
      syncedAtIso: nowIso,
      fields: [{ label: 'Claimed VTO hours', value: `${Math.round(totalClaimed)} hrs` }],
    });
  }

  if (cardKey === 'corp-upcoming-rosters' || cardKey === 'shift-holds') {
    if (shiftHolds.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Team Volunteer Shift Holds',
        provenanceBadge: 'Coordinator signed',
        syncedAtIso: nowIso,
        metricLabel: 'Group volunteer rosters',
      });
    }
    const totalSpots = shiftHolds.reduce((s, h) => s + h.spots_held, 0);
    const totalGrant = shiftHolds.reduce((s, h) => s + h.staged_grant_cents, 0);
    return buildLiveCard({
      headlineValue: cardKey === 'shift-holds' ? String(totalSpots) : `${totalSpots} staff`,
      headlineUnit: `${shiftHolds.length} ${shiftHolds.length === 1 ? 'shift' : 'shifts'}`,
      subline: `${usd(totalGrant)} in Dollars-for-Doers team grants linked to active rosters`,
      provenanceBadge: 'Coordinator signed',
      chart: {
        kind: 'allocation',
        items: shiftHolds.slice(0, 3).map((h) => ({
          label: h.shift_title,
          current: h.spots_held,
          max: Math.max(h.spots_held, 20),
          formatted: `${h.spots_held} spots (${usd(h.staged_grant_cents)})`,
        })),
      },
      citationToken: `csr-shift-holds:fy${ds.fiscalYear}`,
      ledgerLabel: 'Team Volunteer Shift Holds',
      syncedAtIso: stagedHold?.updated_at ?? nowIso,
      fields: [{ label: 'Team grants staged', value: usd(totalGrant) }],
      stagedShiftHold: stagedHold,
    });
  }

  if (cardKey === 'corp-waiver-readiness') {
    if (volunteerLogs.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Volunteer Waiver Ledger',
        provenanceBadge: 'Coordinator signed',
        syncedAtIso: nowIso,
        metricLabel: 'Waiver and QR pass readiness',
      });
    }
    const signed = volunteerLogs.filter((v) => v.waiver_signed).length;
    const synced = volunteerLogs.filter((v) => v.wallet_pass_synced).length;
    return buildLiveCard({
      headlineValue: `${signed} / ${volunteerLogs.length}`,
      headlineUnit: 'waivers signed',
      subline: `${synced} Apple Wallet QR check-in passes synced across ${volunteerLogs.length} volunteer logs`,
      provenanceBadge: 'Coordinator signed',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Digital waivers signed',
            current: signed,
            max: volunteerLogs.length,
            formatted: pct(signed, volunteerLogs.length),
          },
          {
            label: 'Wallet QR passes synced',
            current: synced,
            max: volunteerLogs.length,
            formatted: `${synced} synced`,
          },
        ],
      },
      citationToken: `csr-waiver-readiness:fy${ds.fiscalYear}`,
      ledgerLabel: 'Volunteer Waiver Ledger',
      syncedAtIso: nowIso,
      fields: [{ label: 'Pending waivers', value: String(volunteerLogs.length - signed) }],
    });
  }

  return null;
}
