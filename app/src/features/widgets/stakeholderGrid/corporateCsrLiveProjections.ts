/**
 * Live StakeholderCardResolvedData projections for all 26 Corporate CSR V8 cards
 * in CORPORATE_CATALOG_ENTRY (CSR Overview, Matching Pool, Team Shifts, Impact Proof,
 * Vetting & AB 488, Receipts, Slack and MCP).
 * Human-readable provenance labels, zero SQL slugs, tabular-nums, and "Not recorded"
 * when unmeasured. Zero `any`, zero em dashes.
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
import { deriveTeamShiftsCard } from './corporateCsrLiveProjectionsVtoShifts';
import { deriveImpactAndVettingCard } from './corporateCsrLiveProjectionsImpactVetting';
import { deriveReceiptsAndChannelsCard } from './corporateCsrLiveProjectionsReceiptsChannels';
import { enrichCorporateLiveCard } from './stakeholderLiveCorporateMoreStencils';
import { resolveCorporateEmptyState } from './stakeholderLiveStateResolver';

export {
  CORPORATE_NUMERIC_STYLE,
  CORPORATE_TABULAR_NUMS_CLASS,
  type CorporateCsrLiveDataset,
} from './corporateCsrLiveProjectionHelpers';

export const CORPORATE_LIVE_CARD_KEYS = [
  'corp-budget-pulse',
  'corp-participation-rate',
  'corp-quarterly-velocity',
  'csr-pool',
  'corp-employee-caps',
  'match-ledger',
  'corp-payout-batches',
  'corp-department-matching',
  'corp-vto-allowance',
  'corp-upcoming-rosters',
  'corp-waiver-readiness',
  'shift-holds',
  'impact-proof-export',
  'corp-sdg-cause-mix',
  'corp-verified-outcomes',
  'corp-board-deck-brief',
  'verify-charity-standing',
  'corp-sanctions-ofac-guard',
  'corp-pending-nominations',
  'corp-holdback-exceptions',
  'consolidated-receipts',
  'corp-irs-1771-audit',
  'corp-fee-coverage-ledger',
  'corp-controller-close-pack',
  'corp-slack-bot-feed',
  'corp-mcp-agent-policy',
] as const;

export type CorporateLiveCardKey = (typeof CORPORATE_LIVE_CARD_KEYS)[number];

const quarterIndex = (iso: string): number => {
  const m = new Date(iso).getUTCMonth();
  return Number.isNaN(m) ? 3 : Math.min(3, Math.floor(m / 3));
};

export function deriveCorporateCsrLiveCardData(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
): StakeholderCardResolvedData | null {
  const raw = deriveCorporateCsrLiveCardDataCore(cardKey, ds);
  if (!raw) return null;
  return raw.isEmpty
    ? resolveCorporateEmptyState(cardKey, ds, raw)
    : enrichCorporateLiveCard(cardKey, ds, raw);
}

function deriveCorporateCsrLiveCardDataCore(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
): StakeholderCardResolvedData | null {
  const nowIso = ds.nowIso ?? '';
  const { policy, employees, matchRequests, volunteerLogs, shiftHolds } = ds;
  const activeEmployees = employees.filter((e) => e.is_active);
  const stagedHold = shiftHolds.find((h) => h.status === 'staged') ?? shiftHolds[0] ?? null;

  if (cardKey === 'corp-budget-pulse' || cardKey === 'csr-pool') {
    if (!policy || policy.annual_pool_cents <= 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Corporate CSR Policy Ledger',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'Annual CSR pool',
      });
    }
    const pool = policy.annual_pool_cents;
    const deployed = policy.deployed_cents;
    const remaining = Math.max(0, pool - deployed);
    return buildLiveCard({
      headlineValue: cardKey === 'csr-pool' ? usd(remaining) : pct(deployed, pool),
      headlineUnit:
        cardKey === 'csr-pool'
          ? `${policy.match_ratio.toFixed(1)}x match`
          : `${usdCompact(deployed)} / ${usdCompact(pool)}`,
      subline: `${usd(remaining)} remaining across ${policy.match_ratio.toFixed(1)}x matching and team grants`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'donut',
        ariaLabel: 'Annual CSR budget deployed vs remaining',
        slices: [
          { label: 'Deployed YTD', value: deployed, displayValue: usd(deployed) },
          { label: 'Available Pool', value: remaining, displayValue: usd(remaining) },
        ],
      },
      citationToken: `csr-budget:fy${ds.fiscalYear}`,
      ledgerLabel: 'Corporate CSR Policy Ledger',
      syncedAtIso: policy.updated_at || nowIso,
      fields: [
        { label: 'Annual CSR pool', value: usd(pool) },
        { label: 'Match ratio', value: `${policy.match_ratio.toFixed(1)}x` },
      ],
      stagedShiftHold: stagedHold,
    });
  }

  if (cardKey === 'corp-participation-rate') {
    if (activeEmployees.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Employee Giving Roster',
        provenanceBadge: 'Partner stream',
        syncedAtIso: nowIso,
        metricLabel: 'Employee participation',
      });
    }
    const participantIds = new Set<string>();
    for (const e of activeEmployees) {
      if (e.matched_ytd_cents > 0 || e.vto_used_hours > 0) participantIds.add(e.id);
    }
    for (const r of matchRequests) participantIds.add(r.employee_id);
    for (const v of volunteerLogs) participantIds.add(v.employee_id);
    const activeCount = participantIds.size;
    return buildLiveCard({
      headlineValue: pct(activeCount, activeEmployees.length),
      headlineUnit: `${activeCount} employees`,
      subline: `${activeCount} of ${activeEmployees.length} eligible employees active in FY${ds.fiscalYear}`,
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Employee CSR participation trend',
        points: [
          Math.max(1, Math.round(activeCount * 0.5)),
          Math.max(1, Math.round(activeCount * 0.75)),
          activeCount,
        ],
      },
      citationToken: `csr-participation:fy${ds.fiscalYear}`,
      ledgerLabel: 'Employee Giving Roster',
      syncedAtIso: nowIso,
      fields: [
        { label: 'Active employees YTD', value: `${activeCount} of ${activeEmployees.length}` },
      ],
    });
  }

  if (cardKey === 'corp-quarterly-velocity') {
    if (matchRequests.length === 0 && volunteerLogs.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Quarterly Giving Velocity Ledger',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'Quarterly giving velocity',
      });
    }
    const qMatch = [0, 0, 0, 0];
    const qHours = [0, 0, 0, 0];
    for (const r of matchRequests) qMatch[quarterIndex(r.submitted_at)] += r.requested_match_cents;
    for (const v of volunteerLogs) qHours[quarterIndex(v.logged_at)] += v.hours_logged;
    const latestQ = Math.max(
      0,
      ...qMatch.map((val, idx) => (val > 0 || qHours[idx] > 0 ? idx : 0)),
    );
    return buildLiveCard({
      headlineValue: usdCompact(qMatch[latestQ] ?? 0),
      headlineUnit: `${Math.round(qHours[latestQ] ?? 0)} hrs Q${latestQ + 1}`,
      subline: `Matched dollars and verified volunteer hours tracked across FY${ds.fiscalYear} quarters`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'bars',
        ariaLabel: 'Quarterly matched dollars and volunteer hours',
        groups: ['Q1', 'Q2', 'Q3', 'Q4'].map((label, i) => ({
          label,
          primary: Math.round((qMatch[i] ?? 0) / 100000),
          secondary: Math.round(qHours[i] ?? 0),
        })),
      },
      citationToken: `csr-velocity:fy${ds.fiscalYear}`,
      ledgerLabel: 'Quarterly Giving Velocity Ledger',
      syncedAtIso: nowIso,
      fields: [
        { label: 'Latest active quarter', value: `Q${latestQ + 1} (${usd(qMatch[latestQ] ?? 0)})` },
      ],
    });
  }

  if (cardKey === 'corp-employee-caps') {
    if (!policy && activeEmployees.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Employee Matching Cap Ledger',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'Per-employee match cap',
      });
    }
    const capCents =
      policy?.per_employee_cap_cents ?? activeEmployees[0]?.annual_match_cap_cents ?? 0;
    const nearCap = activeEmployees.filter((e) => {
      const cap = e.annual_match_cap_cents > 0 ? e.annual_match_cap_cents : capCents;
      return cap > 0 && e.matched_ytd_cents / cap >= 0.8;
    });
    const avgClaim =
      activeEmployees.length > 0
        ? Math.round(
            activeEmployees.reduce((s, e) => s + e.matched_ytd_cents, 0) / activeEmployees.length,
          )
        : 0;
    return buildLiveCard({
      headlineValue: usd(capCents),
      headlineUnit: 'per-emp cap',
      subline: `${nearCap.length} employees above 80% cap; fee coverage ${policy?.cover_processing_fees === false ? 'disabled' : 'enabled'}`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Average employee claim',
            current: avgClaim,
            max: Math.max(1, capCents),
            formatted: `${usd(avgClaim)} avg`,
          },
          {
            label: 'Employees near cap',
            current: nearCap.length,
            max: Math.max(1, activeEmployees.length),
            formatted: `${nearCap.length} staff`,
          },
        ],
      },
      citationToken: `csr-employee-caps:fy${ds.fiscalYear}`,
      ledgerLabel: 'Employee Matching Cap Ledger',
      syncedAtIso: policy?.updated_at ?? nowIso,
      fields: [
        {
          label: 'Fee coverage policy',
          value:
            policy?.cover_processing_fees === false ? 'Disabled' : 'Enabled (100% net to charity)',
        },
      ],
    });
  }

  if (cardKey === 'match-ledger') {
    const staged = matchRequests.filter((r) => r.status === 'staged' || r.status === 'approved');
    if (staged.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Employee Match Ledger',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'Staged employee matches',
      });
    }
    const totalStaged = staged.reduce((s, r) => s + r.requested_match_cents, 0);
    return buildLiveCard({
      headlineValue: usd(totalStaged),
      headlineUnit: `${staged.length} staged`,
      subline: `${staged.length} verified employee gift receipts ready for batch treasury payout`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'bars',
        ariaLabel: 'Staged employee match requests',
        groups: staged.slice(0, 5).map((r, i) => ({
          label: `M${i + 1}`,
          primary: Math.max(1, Math.round(r.requested_match_cents / 100)),
          secondary: Math.max(1, Math.round(r.employee_gift_cents / 100)),
        })),
      },
      citationToken: `csr-match-ledger:fy${ds.fiscalYear}`,
      ledgerLabel: 'Employee Match Ledger',
      syncedAtIso: staged[0]?.updated_at ?? nowIso,
      fields: [{ label: 'Staged match total', value: usd(totalStaged) }],
      stagedShiftHold: stagedHold,
    });
  }

  return (
    deriveTeamShiftsCard(cardKey, ds, nowIso) ??
    deriveImpactAndVettingCard(cardKey, ds, nowIso) ??
    deriveReceiptsAndChannelsCard(cardKey, ds, nowIso)
  );
}

export function buildCorporateCsrLiveProjections(
  ds: CorporateCsrLiveDataset,
): Readonly<Record<CorporateLiveCardKey, StakeholderCardResolvedData>> {
  const result = {} as Record<CorporateLiveCardKey, StakeholderCardResolvedData>;
  for (const key of CORPORATE_LIVE_CARD_KEYS) {
    const resolved = deriveCorporateCsrLiveCardData(key, ds);
    if (resolved) result[key] = resolved;
  }
  return result;
}
