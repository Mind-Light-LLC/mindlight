/**
 * Shared formatting helpers and Compliance + Site Visit card projections
 * for Foundation V8 live workspace cards (Wave 3 Cell B3.3).
 * Zero `any`, zero em dashes.
 */
import type { StakeholderCardDefinition } from '@api';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import type { FoundationGmsLiveBundle } from './foundationLiveProjections';

export const FOUNDATION_TABULAR_NUMS_STYLE = { fontVariantNumeric: 'tabular-nums' } as const;

export function formatCompactUsd(cents: number): string {
  const dollars = cents / 100;
  if (Math.abs(dollars) >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(2)}M`;
  if (Math.abs(dollars) >= 100_000) return `$${Math.round(dollars / 1_000)}K`;
  return `$${Math.round(dollars).toLocaleString('en-US')}`;
}

export function formatShortDate(iso: string | null): string {
  if (!iso) return 'Not recorded';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Not recorded';
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function makeResolvedCard(input: {
  isEmpty: boolean;
  headlineValue: string;
  headlineUnit: string;
  subline: string;
  provenanceBadge: string;
  chart: StakeholderCardResolvedData['chart'];
  citationToken: string;
  tableName: string;
  syncedAtIso: string;
  fields: ReadonlyArray<{ label: string; value: string }>;
}): StakeholderCardResolvedData {
  return {
    isEmpty: input.isEmpty,
    headlineValue: input.headlineValue,
    headlineUnit: input.headlineUnit,
    subline: input.subline,
    provenanceBadge: input.provenanceBadge,
    chart: input.chart,
    citation: {
      citationToken: input.citationToken,
      tableName: input.tableName,
      syncedAtIso: input.syncedAtIso,
      fields: input.fields,
    },
    stagedShiftHold: null,
    activePassAllowance: null,
  };
}

export function makeUnmeasuredCard(
  card: StakeholderCardDefinition,
  provenanceBadge: string,
  tableName: string,
  syncedAtIso: string,
  detail = 'Not recorded',
): StakeholderCardResolvedData {
  return makeResolvedCard({
    isEmpty: true,
    headlineValue: 'Not recorded',
    headlineUnit: '',
    subline: detail,
    provenanceBadge,
    chart: null,
    citationToken: `${card.key}:unmeasured`,
    tableName,
    syncedAtIso,
    fields: [
      { label: 'Card', value: card.title },
      { label: 'Measurement', value: 'Not recorded' },
    ],
  });
}

function uniqueGranteeCount(bundle: FoundationGmsLiveBundle): number {
  const ids = new Set<string>();
  for (const a of bundle.awards) {
    if (a.status !== 'cancelled') ids.add(a.nonprofit_id);
  }
  for (const g of bundle.granteeProjections ?? []) ids.add(g.nonprofit_id);
  return ids.size;
}

export function deriveFoundationComplianceAndVisitCard(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
  nowIso: string,
): StakeholderCardResolvedData | null {
  const totalGrantees = uniqueGranteeCount(bundle);

  if (card.key === 'grantee-standing') {
    const verified = bundle.verifiedStandingCount;
    if (verified === undefined || verified === null || totalGrantees === 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'org_assertions',
        nowIso,
        'IRS Pub 78 and California AB 488 standing not yet recorded',
      );
    }
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `${verified} / ${totalGrantees}`,
      headlineUnit: 'good standing',
      subline: 'Automated IRS Pub 78, Form 990, and California AB 488 registry check',
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'IRS Pub 78 501(c)(3)',
            current: verified,
            max: Math.max(1, totalGrantees),
            formatted: `${verified}/${totalGrantees} active`,
          },
          {
            label: 'California AB 488 Registry',
            current: verified,
            max: Math.max(1, totalGrantees),
            formatted: `${verified}/${totalGrantees} current`,
          },
        ],
      },
      citationToken: 'grantee-standing:live',
      tableName: 'org_assertions',
      syncedAtIso: nowIso,
      fields: [{ label: 'Standing verified', value: `${verified} of ${totalGrantees} grantees` }],
    });
  }

  if (card.key === 'fnd-990-currency-check') {
    const currentCount = bundle.form990CurrentCount;
    if (currentCount === undefined || currentCount === null || totalGrantees === 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'org_assertions',
        nowIso,
        'Form 990 e-file currency not yet recorded',
      );
    }
    const pct = Math.round((currentCount / totalGrantees) * 100);
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `${pct}%`,
      headlineUnit: `${currentCount}/${totalGrantees} filed`,
      subline: `${currentCount} of ${totalGrantees} active grantees have current Form 990 filings`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Form 990 e-File Currency',
            current: currentCount,
            max: Math.max(1, totalGrantees),
            formatted: `${currentCount}/${totalGrantees} current`,
          },
        ],
      },
      citationToken: 'fnd-990-currency:live',
      tableName: 'org_assertions',
      syncedAtIso: nowIso,
      fields: [
        { label: 'Delinquent returns', value: String(Math.max(0, totalGrantees - currentCount)) },
      ],
    });
  }

  if (card.key === 'fnd-expenditure-responsibility') {
    const certs = bundle.pub78CertificateCount;
    if (certs === undefined || certs === null || certs <= 0) {
      return makeUnmeasuredCard(
        card,
        'Verified ledger',
        'phil_governance_events',
        nowIso,
        'Pre-disbursement Pub 78 certificates not yet recorded',
      );
    }
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `${certs} certs`,
      headlineUnit: 'Pub 78 sealed',
      subline: 'Time-stamped pre-grant inquiry certificates archived for foundation audit',
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'bars',
        ariaLabel: 'Sealed pre-grant certificates',
        groups: [{ label: 'Archived', primary: certs, secondary: Math.max(certs, totalGrantees) }],
      },
      citationToken: 'fnd-expenditure-responsibility:live',
      tableName: 'phil_governance_events',
      syncedAtIso: nowIso,
      fields: [{ label: 'Sealed certificates', value: String(certs) }],
    });
  }

  if (card.key === 'site-visit-notes') {
    const completed = bundle.siteVisits.filter((v) => v.status === 'completed');
    if (completed.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Partner stream',
        'foundation_site_visits',
        nowIso,
        'No completed site visits recorded yet',
      );
    }
    const withSummary = completed.filter((v) => Boolean(v.shared_summary?.trim())).length;
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `${completed.length} ${completed.length === 1 ? 'visit' : 'visits'}`,
      headlineUnit: `${withSummary} shared`,
      subline: completed[0]?.visit_title ?? 'Completed field observations synced to grantee room',
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Shared summaries synced',
            current: withSummary,
            max: Math.max(1, completed.length),
            formatted: `${withSummary}/${completed.length} synced`,
          },
        ],
      },
      citationToken: `site-visit:${completed[0]?.id ?? 'live'}`,
      tableName: 'foundation_site_visits',
      syncedAtIso: completed[0]?.updated_at ?? nowIso,
      fields: [{ label: 'Latest visit', value: completed[0]?.visit_title ?? 'Not recorded' }],
    });
  }

  if (card.key === 'fnd-upcoming-visit-docket') {
    const upcoming = bundle.siteVisits
      .filter((v) => v.status === 'proposed' || v.status === 'confirmed')
      .sort((a, b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at));
    if (upcoming.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Workspace record',
        'foundation_site_visits',
        nowIso,
        'No upcoming site visits scheduled',
      );
    }
    const next = upcoming[0];
    const confirmedCount = upcoming.filter((v) => v.status === 'confirmed').length;
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: formatShortDate(next.scheduled_start_at),
      headlineUnit: `${upcoming.length} scheduled`,
      subline: next.location_label
        ? `${next.visit_title} (${next.location_label})`
        : next.visit_title,
      provenanceBadge: 'Workspace record',
      chart: {
        kind: 'allocation',
        items: [
          {
            label: 'Confirmed visits',
            current: confirmedCount,
            max: upcoming.length,
            formatted: `${confirmedCount}/${upcoming.length} confirmed`,
          },
        ],
      },
      citationToken: `upcoming-visit:${next.id}`,
      tableName: 'foundation_site_visits',
      syncedAtIso: next.updated_at,
      fields: [{ label: 'Next walkthrough', value: next.visit_title }],
    });
  }

  if (card.key === 'fnd-grantee-clarifications') {
    const threads = bundle.clarificationThreads;
    if (threads.length === 0) {
      return makeUnmeasuredCard(
        card,
        'Partner stream',
        'bilateral_clarification_threads',
        nowIso,
        'No bilateral clarification threads recorded',
      );
    }
    const resolved = threads.filter((t) => t.status === 'resolved' || t.status === 'closed').length;
    const openCount = threads.length - resolved;
    return makeResolvedCard({
      isEmpty: false,
      headlineValue: `${resolved} / ${threads.length}`,
      headlineUnit: openCount === 0 ? 'resolved' : `${openCount} open`,
      subline:
        threads[0]?.subject ?? 'Two-way clarification threads synced with grantee leadership',
      provenanceBadge: 'Partner stream',
      chart: {
        kind: 'sparkline',
        ariaLabel: 'Messages per clarification thread',
        points: threads.slice(0, 6).map((t) => Math.max(1, t.messages.length)),
      },
      citationToken: `clarification:${threads[0]?.id ?? 'live'}`,
      tableName: 'bilateral_clarification_threads',
      syncedAtIso: threads[0]?.last_message_at ?? nowIso,
      fields: [{ label: 'Open threads', value: String(openCount) }],
    });
  }

  return null;
}
