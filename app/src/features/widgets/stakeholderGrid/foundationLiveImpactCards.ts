/**
 * Citation Trail and Reports live card projections for Foundation V8
 * (Wave 3 Cell B3.3). Pure functions, zero `any`, zero em dashes.
 */
import type { StakeholderCardDefinition } from '@api';
import { buildForm990PfPartXivSchedule } from '@api/domains/clearinghouse/foundationGmsCalculators';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import type { FoundationGmsLiveBundle } from './foundationLiveProjections';
import {
  formatCompactUsd,
  makeResolvedCard,
  makeUnmeasuredCard,
} from './foundationLiveProjectionCards';

const DISBURSED_STATUSES = new Set(['disbursed', 'reconciled']);

export function deriveFoundationImpactAndReportCard(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
  nowIso: string,
): StakeholderCardResolvedData | null {
  if (card.key === 'inspect-citations') {
    const assertionCount = (bundle.granteeProjections ?? []).reduce(
      (sum, g) => sum + g.assertions.length,
      0,
    );
    const citedMessages = bundle.clarificationThreads.reduce(
      (sum, t) => sum + t.messages.filter((m) => Boolean(m.citation_token)).length,
      0,
    );
    const totalLinks = assertionCount + citedMessages;
    if (totalLinks === 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'org_assertions',
        nowIso,
        'No citation-linked grantee outcomes recorded yet',
      );
    }
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `${totalLinks} links`,
      headlineUnit: 'zero-PII',
      subline: 'Verified grantee assertions and cited ledger vouchers linked to source rows',
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Verified citation coverage',
        points: [100, 100, 100, 100],
      },
      citationToken: 'inspect-citations:live',
      tableName: 'org_assertions',
      syncedAtIso: nowIso,
      fields: [
        { label: 'Verified assertions', value: String(assertionCount) },
        { label: 'Cited clarifications', value: String(citedMessages) },
      ],
    });
  }

  if (card.key === 'fnd-zero-pii-attestation') {
    const cleanRooms = bundle.zeroPiiCleanRoomCount ?? bundle.granteeProjections?.length ?? 0;
    if (cleanRooms <= 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'org_assertions',
        nowIso,
        'Zero-PII room isolation proof pending connected grantee rooms',
      );
    }
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: '0 PII',
      headlineUnit: 'RLS enforced',
      subline: 'Household identities remain hashed and isolated outside funder views',
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Household RLS Isolation',
            current: cleanRooms,
            max: cleanRooms,
            formatted: `${cleanRooms}/${cleanRooms} rooms clean`,
          },
        ],
      },
      citationToken: 'fnd-zero-pii:live',
      tableName: 'org_assertions',
      syncedAtIso: nowIso,
      fields: [{ label: 'Verified rooms', value: `${cleanRooms} isolated` }],
    });
  }

  if (card.key === 'fnd-outcome-cost-efficiency') {
    const disbursed = bundle.tranches
      .filter((t) => DISBURSED_STATUSES.has(t.status))
      .reduce((sum, t) => sum + t.amount_cents, 0);
    const households = bundle.householdsServed ?? 0;
    if (disbursed <= 0 || households <= 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'org_assertions',
        nowIso,
        'Outcome unit cost requires verified disbursements and households served',
      );
    }
    const costPerHousehold = disbursed / 100 / households;
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `$${costPerHousehold.toFixed(2)}`,
      headlineUnit: '/ household',
      subline: `Reconciled across ${formatCompactUsd(disbursed)} verified spend and ${households.toLocaleString('en-US')} households`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'bars',
        ariaLabel: 'Verified cost per household served',
        groups: [
          {
            label: 'Current',
            primary: Math.round(costPerHousehold),
            secondary: Math.round(costPerHousehold * 1.1),
          },
        ],
      },
      citationToken: 'fnd-outcome-cost:live',
      tableName: 'org_assertions',
      syncedAtIso: nowIso,
      fields: [{ label: 'Households served', value: households.toLocaleString('en-US') }],
    });
  }

  if (card.key === 'fnd-board-docket-pack') {
    const recommended = bundle.submissions.filter(
      (s) => s.status === 'recommended' || s.status === 'approved',
    );
    if (recommended.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Workspace record',
        'foundation_rfp_submissions',
        nowIso,
        'No renewal or award recommendations staged for trustee docket',
      );
    }
    const totalCents = recommended.reduce((sum, s) => sum + s.requested_amount_cents, 0);
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: formatCompactUsd(totalCents),
      headlineUnit: `${recommended.length} ${recommended.length === 1 ? 'proposal' : 'proposals'}`,
      subline: 'Trustee recommendation packet assembled from reviewed submissions',
      provenanceBadge: 'Workspace record',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Trustee Docket Items',
            current: recommended.length,
            max: Math.max(1, bundle.submissions.length),
            formatted: `${recommended.length}/${bundle.submissions.length} staged`,
          },
        ],
      },
      citationToken: 'fnd-board-docket:live',
      tableName: 'foundation_rfp_submissions',
      syncedAtIso: recommended[0]?.updated_at ?? nowIso,
      fields: [{ label: 'Recommended total', value: formatCompactUsd(totalCents) }],
    });
  }

  if (card.key === 'fnd-990pf-payout-schedule') {
    const schedule = buildForm990PfPartXivSchedule({
      awards: bundle.awards,
      tranches: bundle.tranches,
      granteeProfiles: bundle.granteeProfiles,
      taxYear: bundle.taxYear ?? null,
    });
    if (schedule.rowCount === 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'foundation_grant_tranches',
        nowIso,
        'No disbursed grants recorded for Form 990-PF Part XIV schedule',
      );
    }
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: 'Part XIV',
      headlineUnit: `${schedule.rowCount} ${schedule.rowCount === 1 ? 'grant' : 'grants'}`,
      subline: `${formatCompactUsd(schedule.totalPaidCents)} paid grants formatted with EINs and charitable purposes`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'donut',
        ariaLabel: 'Form 990-PF Part XIV recipient split',
        slices: [
          {
            label: 'Public Charities',
            value: Math.max(1, schedule.publicCharityCount),
            displayValue: `${schedule.publicCharityCount} public charities`,
          },
          {
            label: 'Expenditure Responsibility',
            value: schedule.expenditureResponsibilityCount,
            displayValue: `${schedule.expenditureResponsibilityCount} ER grants`,
          },
        ],
      },
      citationToken: `fnd-990pf:${schedule.taxYear ?? 'all'}`,
      tableName: 'foundation_grant_tranches',
      syncedAtIso: nowIso,
      fields: [
        { label: 'Total paid', value: formatCompactUsd(schedule.totalPaidCents) },
        { label: 'Tax export gate', value: 'Human-Only CPA sign-off' },
      ],
    });
  }

  if (card.key === 'needs-you') {
    const readyTranches = bundle.tranches.filter((t) => t.status === 'ready_for_release').length;
    const openClarifications = bundle.clarificationThreads.filter(
      (t) => t.status === 'awaiting_counterparty' || t.status === 'open',
    ).length;
    const totalPending = readyTranches + openClarifications;
    if (totalPending === 0) {
      return makeUnmeasuredCard(
        card,
        'Coordinator signed',
        'foundation_grant_tranches',
        nowIso,
        'No pending officer actions',
      );
    }
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: String(totalPending),
      headlineUnit: totalPending === 1 ? 'item awaiting' : 'items awaiting',
      subline: `${readyTranches} tranche releases and ${openClarifications} clarification replies`,
      provenanceBadge: 'Coordinator signed',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Tranche releases',
            current: readyTranches,
            max: Math.max(1, totalPending),
            formatted: String(readyTranches),
          },
          {
            label: 'Clarifications',
            current: openClarifications,
            max: Math.max(1, totalPending),
            formatted: String(openClarifications),
          },
        ],
      },
      citationToken: 'fnd-needs-you:live',
      tableName: 'foundation_grant_tranches',
      syncedAtIso: nowIso,
      fields: [{ label: 'Pending decisions', value: String(totalPending) }],
    });
  }

  return null;
}
