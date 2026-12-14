/**
 * Enriches Corporate CSR Receipts and Slack & MCP live cards (6 keys).
 * Zero `any`, zero em dashes, zero personal names in chart/pipeline/byStatus labels.
 */
import { buildControllerGlCloseExport } from '../../../api/domains/clearinghouse/corporateCsrGlClose';
import { usd, type CorporateCsrLiveDataset } from './corporateCsrLiveProjectionHelpers';
import { formatShortDate } from './foundationLiveProjectionCards';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import {
  makeStencilNumber,
  makeStencilStatus,
  type StakeholderStencilPayload,
} from './stakeholderStencilModels';

const statusChip = (label: string, tone: 'ok' | 'warn' | 'quiet' | 'danger') =>
  makeStencilStatus(label, tone);

export function buildCorporateReceiptsAndChannelsStencil(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  resolved: StakeholderCardResolvedData,
  sync: string,
): StakeholderStencilPayload | null {
  const { policy, matchRequests, payoutBatches, shiftHolds } = ds;
  switch (cardKey) {
    case 'consolidated-receipts':
      return {
        kind: 'feed',
        entries: matchRequests.slice(0, 4).map((r) => ({
          id: r.id,
          title: `${r.recipient_name} (${usd(r.requested_match_cents)})`,
          detail: r.irs_pub1771_compliant ? 'Pub 1771 compliant' : 'Disclosure review',
          at: r.updated_at,
          when: formatShortDate(r.updated_at),
        })),
        span: `FY${ds.fiscalYear}`,
        zeroLine: 'No archived tax receipts yet.',
      };
    case 'corp-irs-1771-audit':
    case 'corp-controller-close-pack': {
      const pack = buildControllerGlCloseExport({
        corporateName: ds.corporateName,
        fiscalYear: ds.fiscalYear,
        fiscalQuarter: payoutBatches[0]?.fiscal_quarter ?? 'Q4',
        batches: payoutBatches,
        matchRequests,
        employees: ds.employees,
      });
      const audit = pack.pub1771Audit;
      if (cardKey === 'corp-irs-1771-audit') {
        return {
          kind: 'checklist',
          done: audit.compliantCount,
          total: audit.totalReceipts,
          items: [
            {
              id: 'pub1771-ein',
              title: `EIN & cash substantiation (${audit.compliantCount}/${audit.totalReceipts})`,
              state: audit.missingDisclosureCount === 0 ? 'done' : 'due',
              status: statusChip(
                audit.missingDisclosureCount === 0 ? 'Valid' : 'Review',
                audit.missingDisclosureCount === 0 ? 'ok' : 'warn',
              ),
            },
          ],
          zeroLine: 'No receipts queued for IRS Pub 1771 audit.',
        };
      }
      return {
        kind: 'checklist',
        done: pack.isBalanced ? audit.compliantCount : 0,
        total: audit.totalReceipts,
        items: [
          {
            id: 'gl-tie',
            title: `GL 6420 tie-out (${usd(pack.totalDebitsCents)})`,
            state: pack.isBalanced ? 'done' : 'blocked',
            status: statusChip(
              pack.isBalanced ? 'Balanced' : 'Check',
              pack.isBalanced ? 'ok' : 'warn',
            ),
          },
          {
            id: 'pub1771-pack',
            title: `${audit.totalReceipts} substantiation PDFs`,
            state: 'done',
            status: statusChip(`${pack.fiscalQuarter} Ready`, 'ok'),
          },
        ],
        zeroLine: 'No controller close packet staged.',
      };
    }
    case 'corp-fee-coverage-ledger':
      return {
        kind: 'chart',
        headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
        line: resolved.subline,
        plot: {
          variant: 'bars',
          columns: matchRequests.slice(0, 4).map((r, idx) => ({
            label: `M${idx + 1}`,
            values: [
              Math.round(r.fee_coverage_cents / 100),
              Math.round(r.requested_match_cents / 1000),
            ],
          })),
          series: ['Fees ($)', 'Match ($10s)'],
        },
        plotLabel: 'Covered processing fees',
        zeroLine: 'No fee coverage rows recorded yet.',
      };
    case 'corp-slack-bot-feed': {
      const slackRows = [
        ...matchRequests
          .filter((r) => r.source === 'slack_tap')
          .map((r) => ({
            id: r.id,
            title: `Slack match tap: ${r.recipient_name}`,
            detail: usd(r.requested_match_cents),
            at: r.updated_at,
            when: formatShortDate(r.updated_at),
          })),
        ...shiftHolds
          .filter((s) => s.source_channel === 'slack')
          .map((s) => ({
            id: s.id,
            title: `Slack shift claim: ${s.shift_title}`,
            detail: `${s.spots_held} spots`,
            at: s.updated_at,
            when: formatShortDate(s.updated_at),
          })),
      ];
      return {
        kind: 'feed',
        entries:
          slackRows.length > 0
            ? slackRows.slice(0, 4)
            : [
                {
                  id: `slack-${policy?.slack_team_id ?? 'live'}`,
                  title: `Slack workspace ${policy?.slack_team_id ?? ''} connected`,
                  detail: 'Slash commands armed',
                  at: sync,
                  when: formatShortDate(sync),
                },
              ],
        span: 'Q4',
        zeroLine: 'Slack workspace integration not connected.',
      };
    }
    case 'corp-mcp-agent-policy':
      return {
        kind: 'checklist',
        done: policy?.mcp_enabled ? 2 : 0,
        total: 2,
        items: [
          {
            id: 'mcp-read',
            title: 'Read and stage scopes',
            state: policy?.mcp_enabled ? 'done' : 'blocked',
            status: statusChip(
              policy?.mcp_enabled ? 'Guarded' : 'Disabled',
              policy?.mcp_enabled ? 'ok' : 'quiet',
            ),
          },
          {
            id: 'mcp-ach',
            title: 'Autonomous treasury spend',
            state: 'done',
            status: statusChip('Human-Only', 'ok'),
          },
        ],
        zeroLine: 'MCP enterprise guardrail policy disabled.',
      };
    default:
      return null;
  }
}
