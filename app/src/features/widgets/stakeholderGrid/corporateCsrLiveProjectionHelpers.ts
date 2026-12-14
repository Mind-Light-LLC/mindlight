/**
 * Shared types and formatting helpers for Corporate CSR Live Card Projections.
 * Zero `any`, zero em dashes, zero raw SQL slugs.
 */
import type { CorporateCsrPolicy, TeamVolunteerShiftHold } from '@api';
import type {
  CorporateEmployeeRosterRow,
  CorporateMatchRequestRow,
  CorporatePayoutBatchRow,
  CorporateVolunteerLogRow,
} from '../../../api/domains/clearinghouse/corporateCsrLiveTypes';
import type {
  StakeholderCardChartSpec,
  StakeholderCardResolvedData,
} from './stakeholderCardProjections';
import { latestIsoTimestamp } from './stakeholderLiveStateResolver';

export const CORPORATE_TABULAR_NUMS_CLASS = 'tabular-nums';
export const CORPORATE_NUMERIC_STYLE = { fontVariantNumeric: 'tabular-nums' } as const;

export interface CorporateCsrLiveDataset {
  corporateName: string;
  fiscalYear: number;
  policy: CorporateCsrPolicy | null;
  employees: readonly CorporateEmployeeRosterRow[];
  matchRequests: readonly CorporateMatchRequestRow[];
  payoutBatches: readonly CorporatePayoutBatchRow[];
  volunteerLogs: readonly CorporateVolunteerLogRow[];
  shiftHolds: readonly TeamVolunteerShiftHold[];
  partnerOutcomeCount?: number | null;
  quarterlyOutcomeSeries?: readonly number[];
  pendingNominationNames?: readonly string[];
  partnerOutcomesUpdatedAt?: string;
  nowIso?: string;
}

export function computeCorporateCardSyncIso(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  fallback: string,
): string {
  const policyTime = ds.policy?.updated_at;
  const empTimes = ds.employees.filter((e) => e.is_active).map((e) => e.updated_at);
  const matchTimes = ds.matchRequests.map((r) => r.updated_at);
  const batchTimes = ds.payoutBatches.map((b) => b.updated_at);
  const logTimes = ds.volunteerLogs.map((v) => v.updated_at);
  const holdTimes = ds.shiftHolds.map((h) => h.updated_at);

  switch (cardKey) {
    case 'corp-budget-pulse':
    case 'csr-pool':
    case 'corp-mcp-agent-policy':
      return latestIsoTimestamp([policyTime], fallback);
    case 'corp-department-matching':
      return latestIsoTimestamp(empTimes, fallback);
    case 'corp-employee-caps':
      return latestIsoTimestamp([policyTime, ...empTimes], fallback);
    case 'corp-participation-rate':
      return latestIsoTimestamp([...empTimes, ...matchTimes, ...logTimes], fallback);
    case 'corp-quarterly-velocity':
    case 'impact-proof-export':
      return latestIsoTimestamp([...matchTimes, ...logTimes], fallback);
    case 'match-ledger': {
      const stagedTimes = ds.matchRequests
        .filter((r) => r.status === 'staged' || r.status === 'approved')
        .map((r) => r.updated_at);
      return latestIsoTimestamp(stagedTimes.length > 0 ? stagedTimes : matchTimes, fallback);
    }
    case 'corp-payout-batches':
      return latestIsoTimestamp(batchTimes, fallback);
    case 'corp-vto-allowance':
      return latestIsoTimestamp([...empTimes, ...logTimes], fallback);
    case 'corp-upcoming-rosters':
    case 'shift-holds':
      return latestIsoTimestamp(holdTimes, fallback);
    case 'corp-waiver-readiness':
      return latestIsoTimestamp(logTimes, fallback);
    case 'corp-sdg-cause-mix':
    case 'verify-charity-standing':
    case 'corp-sanctions-ofac-guard':
    case 'corp-pending-nominations':
    case 'corp-fee-coverage-ledger':
      return latestIsoTimestamp(matchTimes, fallback);
    case 'corp-board-deck-brief':
      return latestIsoTimestamp([...matchTimes, ...holdTimes], fallback);
    case 'corp-holdback-exceptions':
      return latestIsoTimestamp([policyTime, ...matchTimes], fallback);
    case 'consolidated-receipts':
    case 'corp-irs-1771-audit':
    case 'corp-controller-close-pack':
      return latestIsoTimestamp([...matchTimes, ...batchTimes], fallback);
    case 'corp-slack-bot-feed': {
      const slackMatchTimes = ds.matchRequests
        .filter((r) => r.source === 'slack_tap')
        .map((r) => r.updated_at);
      const slackShiftTimes = ds.shiftHolds
        .filter((s) => s.source_channel === 'slack')
        .map((s) => s.updated_at);
      return latestIsoTimestamp([policyTime, ...slackMatchTimes, ...slackShiftTimes], fallback);
    }
    case 'corp-verified-outcomes':
      return latestIsoTimestamp(
        [ds.partnerOutcomesUpdatedAt, ...matchTimes, ...logTimes, ...batchTimes, policyTime],
        fallback,
      );
    default:
      return fallback;
  }
}

export const usd = (cents: number): string => `$${Math.round(cents / 100).toLocaleString('en-US')}`;

export const usdCompact = (cents: number): string => {
  const dollars = cents / 100;
  if (Math.abs(dollars) >= 1000) return `$${(dollars / 1000).toFixed(1)}K`;
  return usd(cents);
};

export const pct = (numerator: number, denominator: number): string =>
  denominator > 0 ? `${((numerator / denominator) * 100).toFixed(1)}%` : '0.0%';

export const NTEE_PILLAR_LABELS: Readonly<Record<string, string>> = {
  K: 'Food Security',
  B: 'Youth Literacy',
  P: 'Family Stability',
  C: 'Climate and Parks',
  L: 'Housing Access',
  E: 'Community Health',
};

export function nteePillarLabel(code: string | null): string {
  const prefix = (code ?? '').trim().toUpperCase().slice(0, 1);
  return NTEE_PILLAR_LABELS[prefix] ?? 'Community Impact';
}

export function buildLiveCard(params: {
  headlineValue: string;
  headlineUnit: string;
  subline: string;
  provenanceBadge: 'Verified ledger' | 'Partner stream' | 'Coordinator signed' | 'Workspace record';
  chart: StakeholderCardChartSpec | null;
  citationToken: string;
  ledgerLabel: string;
  syncedAtIso: string;
  fields: ReadonlyArray<{ label: string; value: string }>;
  stagedShiftHold?: TeamVolunteerShiftHold | null;
}): StakeholderCardResolvedData {
  return {
    isEmpty: false,
    headlineValue: params.headlineValue,
    headlineUnit: params.headlineUnit,
    subline: params.subline,
    provenanceBadge: params.provenanceBadge,
    chart: params.chart,
    citation: {
      citationToken: params.citationToken,
      tableName: params.ledgerLabel,
      syncedAtIso: params.syncedAtIso,
      fields: params.fields,
    },
    stagedShiftHold: params.stagedShiftHold ?? null,
    activePassAllowance: null,
  };
}

export function buildUnmeasuredCard(params: {
  cardKey: string;
  ledgerLabel: string;
  provenanceBadge: 'Verified ledger' | 'Partner stream' | 'Coordinator signed' | 'Workspace record';
  syncedAtIso: string;
  metricLabel: string;
}): StakeholderCardResolvedData {
  return {
    isEmpty: true,
    headlineValue: 'Not recorded',
    headlineUnit: '',
    subline: 'Not recorded',
    provenanceBadge: params.provenanceBadge,
    chart: null,
    citation: {
      citationToken: `${params.cardKey}:not-recorded`,
      tableName: params.ledgerLabel,
      syncedAtIso: params.syncedAtIso,
      fields: [
        { label: params.metricLabel, value: 'Not recorded' },
        { label: 'Measurement status', value: 'Not recorded' },
      ],
    },
    stagedShiftHold: null,
    activePassAllowance: null,
  };
}
