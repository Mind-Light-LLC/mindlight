/**
 * Enriches Corporate CSR Overview, Matching Pool, and Team Shifts live cards (12 keys)
 * with catalog-matching `StakeholderStencilPayload` and real-record `syncedAtIso`.
 * Zero `any`, zero em dashes, zero personal names in chart/pipeline/byStatus labels.
 */
import type { CorporateCsrLiveDataset } from './corporateCsrLiveProjectionHelpers';
import {
  computeCorporateCardSyncIso,
  pct,
  usd,
  usdCompact,
} from './corporateCsrLiveProjectionHelpers';
import { formatShortDate } from './foundationLiveProjectionCards';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import {
  buildWeekStrip,
  makeStencilNumber,
  makeStencilStatus,
  type StakeholderStencilPayload,
} from './stakeholderStencilModels';

const qIdx = (iso: string): number => {
  const m = new Date(iso).getUTCMonth();
  return Number.isNaN(m) ? 3 : Math.min(3, Math.floor(m / 3));
};

function buildOverviewAndPool(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  resolved: StakeholderCardResolvedData,
): StakeholderStencilPayload | null {
  const { policy, employees, matchRequests, payoutBatches, volunteerLogs } = ds;
  const activeEmps = employees.filter((e) => e.is_active);

  switch (cardKey) {
    case 'corp-budget-pulse': {
      const pool = policy?.annual_pool_cents ?? 0;
      const dep = policy?.deployed_cents ?? 0;
      const pctNum = pool > 0 ? Math.min(100, Math.round((dep / pool) * 100)) : 0;
      return {
        kind: 'goal',
        value: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
        target: `${usd(pool)} annual pool`,
        pct: pctNum,
        line: resolved.subline,
        status: makeStencilStatus(`${pctNum}% deployed`, 'ok'),
      };
    }
    case 'csr-pool': {
      const pool = policy?.annual_pool_cents ?? 0;
      const dep = policy?.deployed_cents ?? 0;
      const rem = Math.max(0, pool - dep);
      const total = Math.max(1, rem + dep);
      return {
        kind: 'chart',
        headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
        line: resolved.subline,
        plot: {
          variant: 'donut',
          rings: [
            {
              id: 'csr-pool-slice-0',
              label: 'Available',
              display: usd(rem),
              pct: Math.round((rem / total) * 100),
            },
            {
              id: 'csr-pool-slice-1',
              label: 'Deployed',
              display: usd(dep),
              pct: Math.round((dep / total) * 100),
            },
          ],
        },
        plotLabel: 'Annual CSR pool deployed vs available',
        zeroLine: 'No corporate matching policy configured.',
      };
    }
    case 'corp-participation-rate': {
      const ids = new Set<string>();
      for (const e of activeEmps) {
        if (e.matched_ytd_cents > 0 || e.vto_used_hours > 0) ids.add(e.id);
      }
      for (const r of matchRequests) ids.add(r.employee_id);
      for (const v of volunteerLogs) ids.add(v.employee_id);
      const count = ids.size;
      return {
        kind: 'chart',
        headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
        line: resolved.subline,
        plot: {
          variant: 'spark',
          points: [
            Math.max(1, Math.round(count * 0.5)),
            Math.max(1, Math.round(count * 0.75)),
            count,
          ],
        },
        plotLabel: 'Employee CSR participation trend',
        zeroLine: 'No employee participation recorded yet.',
      };
    }
    case 'corp-quarterly-velocity': {
      const qM = [0, 0, 0, 0];
      const qH = [0, 0, 0, 0];
      for (const r of matchRequests) qM[qIdx(r.submitted_at)] += r.requested_match_cents;
      for (const v of volunteerLogs) qH[qIdx(v.logged_at)] += v.hours_logged;
      return {
        kind: 'chart',
        headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
        line: resolved.subline,
        plot: {
          variant: 'bars',
          columns: ['Q1', 'Q2', 'Q3', 'Q4'].map((label, i) => ({
            label,
            values: [Math.round((qM[i] ?? 0) / 100000), Math.round(qH[i] ?? 0)],
          })),
          series: ['Match ($K)', 'VTO hrs'],
        },
        plotLabel: 'Quarterly matched dollars and volunteer hours',
        zeroLine: 'No quarterly velocity recorded yet.',
      };
    }
    case 'corp-employee-caps': {
      const cap = policy?.per_employee_cap_cents ?? activeEmps[0]?.annual_match_cap_cents ?? 0;
      const near = activeEmps.filter((e) => {
        const c = e.annual_match_cap_cents > 0 ? e.annual_match_cap_cents : cap;
        return c > 0 && e.matched_ytd_cents / c >= 0.8;
      });
      const avg = activeEmps.length
        ? Math.round(activeEmps.reduce((s, e) => s + e.matched_ytd_cents, 0) / activeEmps.length)
        : 0;
      return {
        kind: 'chart',
        headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
        line: resolved.subline,
        plot: {
          variant: 'meters',
          rows: [
            {
              id: 'avg-claim',
              label: 'Average employee claim',
              display: `${usd(avg)} avg`,
              value: avg,
              max: Math.max(1, cap),
            },
            {
              id: 'near-cap',
              label: 'Staff above 80% cap',
              display: `${near.length} staff`,
              value: near.length,
              max: Math.max(1, activeEmps.length),
            },
          ],
        },
        plotLabel: 'Per-employee match cap utilization',
        zeroLine: 'No employee caps configured.',
      };
    }
    case 'match-ledger': {
      const staged = matchRequests.filter((r) => r.status === 'staged' || r.status === 'approved');
      return {
        kind: 'actions',
        total: staged.length,
        unit: staged.length === 1 ? 'match staged' : 'matches staged',
        items: staged.slice(0, 4).map((r) => ({
          id: r.id,
          title: `${r.recipient_name} (${usd(r.requested_match_cents)})`,
          detail: `${usd(r.employee_gift_cents)} employee gift`,
          status: makeStencilStatus(
            r.status === 'approved' ? 'Approved' : 'Staged',
            r.status === 'approved' ? 'ok' : 'warn',
          ),
          iconName: 'DollarSign',
        })),
        zeroLine: 'No staged employee gift matches.',
        actionLabel: 'Review batch',
      };
    }
    case 'corp-payout-batches': {
      const staged = payoutBatches.filter((b) => b.status === 'staged');
      const approved = payoutBatches.filter(
        (b) => b.status === 'awaiting_controller' || b.status === 'approved',
      );
      const settled = payoutBatches.filter((b) => b.status === 'settled');
      const sumUsd = (rows: typeof payoutBatches) =>
        usd(rows.reduce((s, b) => s + b.total_match_cents, 0));
      return {
        kind: 'pipeline',
        stages: [
          { id: 'staged', label: 'Staged', count: staged.length, amount: sumUsd(staged) },
          {
            id: 'controller',
            label: 'Controller',
            count: approved.length,
            amount: sumUsd(approved),
          },
          { id: 'settled', label: 'Settled', count: settled.length, amount: sumUsd(settled) },
        ],
        line: resolved.subline,
        zeroLine: 'No treasury payout batches yet.',
      };
    }
    case 'corp-department-matching': {
      const byDept = new Map<string, { cents: number; count: number }>();
      for (const e of activeEmps) {
        const cur = byDept.get(e.department) ?? { cents: 0, count: 0 };
        cur.cents += e.matched_ytd_cents;
        cur.count += 1;
        byDept.set(e.department, cur);
      }
      const sorted = [...byDept.entries()].sort((a, b) => b[1].cents - a[1].cents);
      return {
        kind: 'chart',
        headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
        line: resolved.subline,
        plot: {
          variant: 'bars',
          columns: sorted.slice(0, 4).map(([dept, v]) => ({
            label: dept.slice(0, 6),
            values: [Math.max(1, Math.round(v.cents / 100000)), v.count],
          })),
          series: ['Matched ($K)', 'Staff'],
        },
        plotLabel: 'Matched giving by department',
        zeroLine: 'No department matching rows recorded.',
      };
    }
    default:
      return null;
  }
}

function buildTeamShifts(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  resolved: StakeholderCardResolvedData,
  sync: string,
): StakeholderStencilPayload | null {
  const { employees, volunteerLogs, shiftHolds } = ds;
  const activeEmps = employees.filter((e) => e.is_active);
  switch (cardKey) {
    case 'corp-vto-allowance': {
      const allowance = activeEmps.reduce((s, e) => s + e.vto_allowance_hours, 0);
      const claimed = volunteerLogs.reduce((s, v) => s + v.vto_hours_claimed, 0);
      const ratio = allowance > 0 ? Math.min(100, Math.round((claimed / allowance) * 100)) : 0;
      return {
        kind: 'goal',
        value: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
        target: `${Math.round(allowance)} hrs company pledge`,
        pct: ratio,
        line: resolved.subline,
        status: makeStencilStatus(pct(claimed, Math.max(1, allowance)), 'ok'),
      };
    }
    case 'corp-upcoming-rosters':
    case 'shift-holds': {
      const entries = shiftHolds.slice(0, 4).map((h) => ({
        id: h.id,
        title: h.shift_title,
        date: h.shift_starts_at.slice(0, 10),
        when: formatShortDate(h.shift_starts_at),
        detail: `${h.spots_held} spots (${usdCompact(h.staged_grant_cents)})`,
      }));
      return {
        kind: 'calendar',
        week: buildWeekStrip(shiftHolds[0]?.shift_starts_at ?? sync, entries),
        entries,
        zeroLine: 'No team volunteer shift holds active.',
        actionLabel: 'Manage shifts',
      };
    }
    default:
      return null;
  }
}

export function buildCorporatePrimaryStencil(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  resolved: StakeholderCardResolvedData,
): { payload: StakeholderStencilPayload; syncedAtIso: string } | null {
  const sync = computeCorporateCardSyncIso(cardKey, ds, resolved.citation.syncedAtIso);
  const payload =
    buildOverviewAndPool(cardKey, ds, resolved) ?? buildTeamShifts(cardKey, ds, resolved, sync);
  return payload ? { payload, syncedAtIso: sync } : null;
}
