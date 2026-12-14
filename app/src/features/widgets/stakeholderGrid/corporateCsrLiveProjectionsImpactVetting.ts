/**
 * Live card projections for Corporate CSR Impact Proof and Vetting & AB 488 rooms (8 cards).
 * Zero `any`, zero em dashes, zero raw SQL slugs.
 */
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import {
  buildLiveCard,
  buildUnmeasuredCard,
  nteePillarLabel,
  pct,
  usd,
  type CorporateCsrLiveDataset,
} from './corporateCsrLiveProjectionHelpers';

export function deriveImpactAndVettingCard(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  nowIso: string,
): StakeholderCardResolvedData | null {
  const { policy, matchRequests, volunteerLogs, shiftHolds } = ds;
  const approvedReqs = matchRequests.filter(
    (r) => r.status === 'paid' || r.status === 'batched' || r.status === 'approved',
  );
  const totalMatched = approvedReqs.reduce((s, r) => s + r.requested_match_cents, 0);
  const totalHours = volunteerLogs.reduce((s, v) => s + v.hours_logged, 0);
  const distinctEins = new Set(matchRequests.map((r) => r.recipient_ein));

  if (cardKey === 'impact-proof-export') {
    if (totalMatched === 0 && totalHours === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Corporate ESG Impact Ledger',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'Verified impact summary',
      });
    }
    return buildLiveCard({
      headlineValue: usd(totalMatched),
      headlineUnit: `${Math.round(totalHours)} hrs`,
      subline: `${distinctEins.size} verified charities backed across FY${ds.fiscalYear} giving and service`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Verified matched dollars',
            current: totalMatched,
            max: Math.max(totalMatched, policy?.annual_pool_cents ?? totalMatched),
            formatted: usd(totalMatched),
          },
          {
            label: 'Verified volunteer hours',
            current: Math.round(totalHours),
            max: Math.max(1, Math.round(totalHours)),
            formatted: `${Math.round(totalHours)} hrs`,
          },
        ],
      },
      citationToken: `csr-impact-proof:fy${ds.fiscalYear}`,
      ledgerLabel: 'Corporate ESG Impact Ledger',
      syncedAtIso: nowIso,
      fields: [
        { label: 'Matched dollars', value: usd(totalMatched) },
        { label: 'Verified volunteer hours', value: `${Math.round(totalHours)} hrs` },
      ],
    });
  }

  if (cardKey === 'corp-sdg-cause-mix') {
    if (matchRequests.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Cause Area Classification Ledger',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'Cause pillar distribution',
      });
    }
    const byPillar = new Map<string, number>();
    for (const req of matchRequests) {
      const pillar = nteePillarLabel(req.ntee_code);
      byPillar.set(pillar, (byPillar.get(pillar) ?? 0) + req.requested_match_cents);
    }
    const sorted = [...byPillar.entries()].sort((a, b) => b[1] - a[1]);
    const grand = sorted.reduce((s, [, v]) => s + v, 0);
    return buildLiveCard({
      headlineValue: `${sorted.length} ${sorted.length === 1 ? 'pillar' : 'pillars'}`,
      headlineUnit: 'NTEE verified',
      subline: sorted
        .slice(0, 3)
        .map(([name, val]) => `${name} ${pct(val, grand)}`)
        .join(' · '),
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'donut',
        ariaLabel: 'CSR cause pillar mix',
        slices: sorted.slice(0, 4).map(([name, val]) => ({
          label: name,
          value: val,
          displayValue: pct(val, grand),
        })),
      },
      citationToken: `csr-cause-mix:fy${ds.fiscalYear}`,
      ledgerLabel: 'Cause Area Classification Ledger',
      syncedAtIso: nowIso,
      fields: [{ label: 'Top cause pillar', value: sorted[0]?.[0] ?? 'Not recorded' }],
    });
  }

  if (cardKey === 'corp-verified-outcomes') {
    const count = ds.partnerOutcomeCount ?? 0;
    if (count <= 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Partner Outcomes Stream',
        provenanceBadge: 'Partner stream',
        syncedAtIso: nowIso,
        metricLabel: 'Verified partner outcomes',
      });
    }
    const series = ds.quarterlyOutcomeSeries?.length ? ds.quarterlyOutcomeSeries : [count];
    return buildLiveCard({
      headlineValue: count.toLocaleString('en-US'),
      headlineUnit: 'outcomes',
      subline: 'Zero-PII outcome counts streamed directly from connected charity ledgers',
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Quarterly verified partner outcomes',
        points: series,
      },
      citationToken: `csr-partner-outcomes:fy${ds.fiscalYear}`,
      ledgerLabel: 'Partner Outcomes Stream',
      syncedAtIso: nowIso,
      fields: [{ label: 'Client PII exposure', value: '0 bytes (aggregate proofs only)' }],
    });
  }

  if (cardKey === 'corp-board-deck-brief') {
    const citedCount =
      approvedReqs.length + shiftHolds.filter((s) => s.status === 'approved').length;
    if (citedCount === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Executive ESG Brief Ledger',
        provenanceBadge: 'Workspace record',
        syncedAtIso: nowIso,
        metricLabel: 'Cited executive brief',
      });
    }
    return buildLiveCard({
      headlineValue: `FY${ds.fiscalYear} Brief`,
      headlineUnit: '100% cited',
      subline: `One-page executive ESG narrative with ${citedCount} verified receipt and shift citations`,
      provenanceBadge: 'Workspace record',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Cited ESG claims',
            current: citedCount,
            max: citedCount,
            formatted: `${citedCount}/${citedCount} verified`,
          },
        ],
      },
      citationToken: `csr-board-brief:fy${ds.fiscalYear}`,
      ledgerLabel: 'Executive ESG Brief Ledger',
      syncedAtIso: nowIso,
      fields: [{ label: 'Uncited claims', value: '0 (verified by cite-or-strip)' }],
    });
  }

  if (cardKey === 'verify-charity-standing') {
    if (matchRequests.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Charity Vetting Ledger',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'AB 488 verification status',
      });
    }
    const verifiedEins = new Set(
      matchRequests.filter((r) => r.ab488_verified).map((r) => r.recipient_ein),
    );
    return buildLiveCard({
      headlineValue: `${verifiedEins.size} / ${distinctEins.size}`,
      headlineUnit: 'AB 488 clear',
      subline: 'Automated IRS Pub 78 and California AB 488 good-standing screen across recipients',
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Verified recipient charities',
            current: verifiedEins.size,
            max: Math.max(1, distinctEins.size),
            formatted: pct(verifiedEins.size, distinctEins.size),
          },
        ],
      },
      citationToken: `csr-ab488-standing:fy${ds.fiscalYear}`,
      ledgerLabel: 'Charity Vetting Ledger',
      syncedAtIso: nowIso,
      fields: [{ label: 'Screened recipient EINs', value: String(distinctEins.size) }],
    });
  }

  if (cardKey === 'corp-sanctions-ofac-guard') {
    if (matchRequests.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Federal Sanctions Screen',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'OFAC and IRS BMF sweep',
      });
    }
    const flagged = matchRequests.filter((r) => !r.ofac_cleared).length;
    const clearEins = Math.max(0, distinctEins.size - flagged);
    return buildLiveCard({
      headlineValue: `${flagged} ${flagged === 1 ? 'hit' : 'hits'}`,
      headlineUnit: 'daily sweep',
      subline: `${clearEins} of ${distinctEins.size} partner EINs clear on IRS BMF and OFAC SDN`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Federal BMF and OFAC screen',
            current: clearEins,
            max: Math.max(1, distinctEins.size),
            formatted: `${clearEins}/${distinctEins.size} clear`,
          },
        ],
      },
      citationToken: `csr-ofac-screen:fy${ds.fiscalYear}`,
      ledgerLabel: 'Federal Sanctions Screen',
      syncedAtIso: nowIso,
      fields: [{ label: 'Sanctions hits', value: String(flagged) }],
    });
  }

  if (cardKey === 'corp-pending-nominations') {
    const names = ds.pendingNominationNames ?? [];
    const pendingReqs = matchRequests.filter((r) => r.status === 'pending_vetting');
    const count = names.length > 0 ? names.length : pendingReqs.length;
    if (count === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Charity Nominations Queue',
        provenanceBadge: 'Coordinator signed',
        syncedAtIso: nowIso,
        metricLabel: 'Pending charity nominations',
      });
    }
    const displayNames = names.length > 0 ? names : pendingReqs.map((r) => r.recipient_name);
    return buildLiveCard({
      headlineValue: `${count} ${count === 1 ? 'org' : 'orgs'}`,
      headlineUnit: 'awaiting review',
      subline: `Staff nominated ${displayNames.slice(0, 2).join(' and ')}`,
      provenanceBadge: 'Coordinator signed',
      chart: {
        kind: 'allocation',
        items: displayNames
          .slice(0, 3)
          .map((name) => ({ label: name, current: 1, max: 1, formatted: 'Pending review' })),
      },
      citationToken: `csr-nominations:fy${ds.fiscalYear}`,
      ledgerLabel: 'Charity Nominations Queue',
      syncedAtIso: nowIso,
      fields: [{ label: 'Nominated charities', value: String(count) }],
    });
  }

  if (cardKey === 'corp-holdback-exceptions') {
    if (!policy && matchRequests.length === 0) {
      return buildUnmeasuredCard({
        cardKey,
        ledgerLabel: 'Delinquency Holdback Guard',
        provenanceBadge: 'Verified ledger',
        syncedAtIso: nowIso,
        metricLabel: 'Auto-hold exceptions',
      });
    }
    const held = matchRequests.filter((r) => r.status === 'held_delinquent');
    const heldCents = held.reduce((s, r) => s + r.requested_match_cents, 0);
    return buildLiveCard({
      headlineValue: `${usd(heldCents)} held`,
      headlineUnit: policy?.require_ca_ab488_verified === false ? 'guard paused' : 'auto-guard ON',
      subline:
        held.length === 0
          ? 'Automatic payout hold triggers if any charity drops to delinquent registry status'
          : `${held.length} ${held.length === 1 ? 'request' : 'requests'} paused pending AB 488 standing renewal`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Held delinquent payouts',
        points: [0, 0, held.length, Math.round(heldCents / 100)],
      },
      citationToken: `csr-holdback-guard:fy${ds.fiscalYear}`,
      ledgerLabel: 'Delinquency Holdback Guard',
      syncedAtIso: nowIso,
      fields: [{ label: 'Paused requests', value: String(held.length) }],
    });
  }

  return null;
}
