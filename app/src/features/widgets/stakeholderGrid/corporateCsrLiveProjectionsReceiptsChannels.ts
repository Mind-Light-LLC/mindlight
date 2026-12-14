/**
 * Live card projections for Corporate CSR Receipts and Slack & MCP rooms (6 cards):
 * consolidated-receipts, corp-irs-1771-audit, corp-fee-coverage-ledger,
 * corp-controller-close-pack, corp-slack-bot-feed, corp-mcp-agent-policy.
 * Zero `any`, zero em dashes, zero raw SQL slugs.
 */
import { buildControllerGlCloseExport } from '../../../api/domains/clearinghouse/corporateCsrGlClose';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import {
  buildLiveCard,
  buildUnmeasuredCard,
  pct,
  usd,
  type CorporateCsrLiveDataset,
} from './corporateCsrLiveProjectionHelpers';

export function deriveReceiptsAndChannelsCard(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  nowIso: string,
): StakeholderCardResolvedData | null {
  const { policy, matchRequests, payoutBatches, shiftHolds } = ds;
  const approvedReqs = matchRequests.filter(
    (r) => r.status === 'paid' || r.status === 'batched' || r.status === 'approved',
  );
  const totalMatched = approvedReqs.reduce((s, r) => s + r.requested_match_cents, 0);
  const distinctEins = new Set(matchRequests.map((r) => r.recipient_ein));

  if (
    cardKey === 'consolidated-receipts' ||
    cardKey === 'corp-irs-1771-audit' ||
    cardKey === 'corp-controller-close-pack'
  ) {
    const closePack = buildControllerGlCloseExport({
      corporateName: ds.corporateName,
      fiscalYear: ds.fiscalYear,
      fiscalQuarter: payoutBatches[0]?.fiscal_quarter ?? 'Q4',
      batches: payoutBatches,
      matchRequests,
      employees: ds.employees,
    });
    const audit = closePack.pub1771Audit;
    if (audit.totalReceipts === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Tax Substantiation Archive',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'IRS Pub 1771 substantiation',
      });
    }
    if (cardKey === 'consolidated-receipts') {
      return buildLiveCard({
        headlineValue: `${audit.totalReceipts} receipts`,
        headlineUnit: `${distinctEins.size} EINs`,
        subline: `${usd(totalMatched)} substantiated across FY${ds.fiscalYear} matching payouts`,
        provenanceBadge: 'Verified ledger',
        chart: {
          kind: 'allocation',
          items: [
            {
              label: 'Archived 501(c)(3) receipts',
              current: audit.compliantCount,
              max: audit.totalReceipts,
              formatted: `${audit.compliantCount}/${audit.totalReceipts} verified`,
            },
          ],
        },
        citationToken: `csr-receipt-archive:fy${ds.fiscalYear}`,
        ledgerLabel: 'Tax Substantiation Archive',
        syncedAtIso: nowIso,
        fields: [{ label: 'Archived receipts', value: String(audit.totalReceipts) }],
      });
    }
    if (cardKey === 'corp-irs-1771-audit') {
      return buildLiveCard({
        headlineValue: pct(audit.compliantCount, audit.totalReceipts),
        headlineUnit: `${audit.compliantCount} / ${audit.totalReceipts} valid`,
        subline:
          audit.missingDisclosureCount === 0
            ? 'Every receipt carries EIN, date, cash amount, and zero quid-pro-quo attestation'
            : `${audit.missingDisclosureCount} receipts require quid-pro-quo disclosure review`,
        provenanceBadge: 'Verified ledger',
        chart: {
          kind: 'donut',
          ariaLabel: 'IRS Pub 1771 receipt audit status',
          slices: [
            {
              label: 'Pub 1771 Compliant',
              value: audit.compliantCount,
              displayValue: `${audit.compliantCount} valid`,
            },
            {
              label: 'Needs Review',
              value: audit.missingDisclosureCount,
              displayValue: `${audit.missingDisclosureCount} open`,
            },
          ],
        },
        citationToken: `csr-pub1771-audit:fy${ds.fiscalYear}`,
        ledgerLabel: 'Tax Substantiation Archive',
        syncedAtIso: nowIso,
        fields: [{ label: 'Missing disclosures', value: String(audit.missingDisclosureCount) }],
      });
    }
    return buildLiveCard({
      headlineValue: closePack.isBalanced ? `${closePack.fiscalQuarter} Ready` : 'Out of Balance',
      headlineUnit: 'NetSuite + QBO',
      subline: `Balanced GL journal (${usd(closePack.totalDebitsCents)}) and ${audit.totalReceipts} substantiation records`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'GL and tax tie-out',
            current: audit.compliantCount,
            max: audit.totalReceipts,
            formatted: pct(audit.compliantCount, audit.totalReceipts),
          },
        ],
      },
      citationToken: `csr-close-pack:fy${ds.fiscalYear}-${closePack.fiscalQuarter.toLowerCase()}`,
      ledgerLabel: 'Controller Close Packet',
      syncedAtIso: nowIso,
      fields: [
        { label: 'Expense account', value: 'GL 6420 Charitable Contributions' },
        { label: 'Balanced journal total', value: usd(closePack.totalDebitsCents) },
      ],
    });
  }

  if (cardKey === 'corp-fee-coverage-ledger') {
    if (matchRequests.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Fee Coverage Ledger',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'Covered processing fees',
      });
    }
    const totalFees = matchRequests.reduce((s, r) => s + r.fee_coverage_cents, 0);
    return buildLiveCard({
      headlineValue: usd(totalFees),
      headlineUnit: 'fees covered',
      subline: `Processing fees absorbed by company so charities received ${usd(totalMatched)} net`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Net charity delivery',
            current: 100,
            max: 100,
            formatted: policy?.cover_processing_fees === false ? 'Off' : '100% net',
          },
        ],
      },
      citationToken: `csr-fee-coverage:fy${ds.fiscalYear}`,
      ledgerLabel: 'Fee Coverage Ledger',
      syncedAtIso: nowIso,
      fields: [{ label: 'Total fees covered', value: usd(totalFees) }],
    });
  }

  if (cardKey === 'corp-slack-bot-feed') {
    if (!policy?.slack_team_id) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Slack Giving Channel',
        provenanceBadge: 'Partner stream',
        syncedAtIso: nowIso,
        metricLabel: 'Slack workspace connection',
      });
    }
    const slackMatches = matchRequests.filter((r) => r.source === 'slack_tap').length;
    const slackShifts = shiftHolds.filter((s) => s.source_channel === 'slack').length;
    return buildLiveCard({
      headlineValue: 'Connected',
      headlineUnit: `${slackMatches + slackShifts} actions`,
      subline: `Workspace ${policy.slack_team_id} · ${slackShifts} shift claims and ${slackMatches} match taps`,
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Slack CSR activity',
        points: [1, Math.max(1, slackShifts), Math.max(1, slackMatches + slackShifts)],
      },
      citationToken: `csr-slack:${policy.slack_team_id}`,
      ledgerLabel: 'Slack Giving Channel',
      syncedAtIso: nowIso,
      fields: [{ label: 'Connected workspace', value: policy.slack_team_id }],
    });
  }

  if (cardKey === 'corp-mcp-agent-policy') {
    if (!policy || !policy.mcp_enabled) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Enterprise Agent Policy',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'MCP guardrail state',
      });
    }
    return buildLiveCard({
      headlineValue: policy.mcp_enabled ? 'Guarded' : 'Disabled',
      headlineUnit: policy.mcp_enabled ? 'Read + Stage' : 'Off',
      subline:
        'Enterprise agents may query standing and stage holds; ACH disbursements stay Human-Only',
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Read and stage scopes',
            current: policy.mcp_enabled ? 1 : 0,
            max: 1,
            formatted: policy.mcp_enabled ? 'Enabled' : 'Disabled',
          },
          {
            label: 'Autonomous treasury spend',
            current: 0,
            max: 1,
            formatted: 'Blocked (Human-Only)',
          },
        ],
      },
      citationToken: `csr-mcp-policy:fy${ds.fiscalYear}`,
      ledgerLabel: 'Enterprise Agent Policy',
      syncedAtIso: nowIso,
      fields: [{ label: 'Treasury gate', value: 'Strictly Human-Only' }],
    });
  }

  return null;
}
