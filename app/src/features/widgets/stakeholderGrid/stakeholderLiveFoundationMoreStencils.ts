/**
 * Enriches Foundation GMS Compliance, Site Visits, Citation Trail, Reports,
 * and `needs-you` live cards (12 keys) with `StakeholderStencilPayload` and `syncedAtIso`.
 * Zero `any`, zero em dashes, zero personal names in chart/pipeline/byStatus labels.
 */
import type { StakeholderCardDefinition } from '@api';
import type { FoundationGmsLiveBundle } from './foundationLiveProjections';
import { formatCompactUsd, formatShortDate } from './foundationLiveProjectionCards';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import { latestIsoOrNull, latestIsoTimestamp } from './stakeholderLiveStateResolver';
import {
  buildWeekStrip,
  makeStencilNumber,
  makeStencilStatus,
  type StakeholderStencilPayload,
} from './stakeholderStencilModels';

interface SyncCtx {
  readonly baseSync: string;
  readonly awardSync: string | null;
  readonly trancheSync: string | null;
  readonly roomSync: string | null;
}

function buildComplianceAndVisitPayload(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
  ctx: SyncCtx,
): { payload: StakeholderStencilPayload; syncedAtIso: string } | null {
  const activeAwards = bundle.awards.filter((a) => a.status !== 'cancelled');
  switch (card.key) {
    case 'grantee-standing': {
      const verified = bundle.verifiedStandingCount ?? 0;
      const profiles = Object.values(bundle.granteeProfiles ?? {});
      const members =
        profiles.length > 0
          ? profiles.slice(0, 5).map((p) => ({
              id: p.nonprofitId,
              title: p.legalName,
              detail: p.foundationStatus,
              kind: 'organization' as const,
              status: makeStencilStatus('Good standing', 'ok'),
            }))
          : (bundle.granteeProjections ?? []).slice(0, 5).map((g) => ({
              id: g.grant_id,
              title: g.financial_summary?.nonprofit_name ?? 'Active grantee',
              detail: 'IRS Pub 78 + AB 488 clear',
              kind: 'organization' as const,
              status: makeStencilStatus('Good standing', 'ok'),
            }));
      return {
        syncedAtIso: latestIsoTimestamp([ctx.awardSync, ctx.roomSync], ctx.baseSync),
        payload: {
          kind: 'roster',
          total: members.length || verified,
          unit: 'good standing',
          members,
          byStatus: [{ label: 'Good standing', tone: 'ok', count: verified }],
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'fnd-990-currency-check': {
      const current = bundle.form990CurrentCount ?? 0;
      const profiles = Object.values(bundle.granteeProfiles ?? {});
      const source =
        profiles.length > 0
          ? profiles
          : activeAwards.map((a) => ({ nonprofitId: a.nonprofit_id, legalName: a.award_title }));
      return {
        syncedAtIso: latestIsoTimestamp([ctx.awardSync, ctx.roomSync], ctx.baseSync),
        payload: {
          kind: 'checklist',
          done: current,
          total: Math.max(current, source.length),
          items: source.slice(0, 4).map((item, idx) => ({
            id: `f990-${item.nonprofitId}-${idx}`,
            title: `${item.legalName} Form 990`,
            state: idx < current ? ('done' as const) : ('due' as const),
            status: makeStencilStatus(
              idx < current ? 'Current' : 'Due',
              idx < current ? 'ok' : 'warn',
            ),
          })),
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'fnd-expenditure-responsibility': {
      const certs = bundle.pub78CertificateCount ?? 0;
      return {
        syncedAtIso: latestIsoTimestamp([ctx.awardSync, ctx.trancheSync], ctx.baseSync),
        payload: {
          kind: 'feed',
          entries: activeAwards.slice(0, 4).map((a) => ({
            id: `er-${a.id}`,
            title: `IRS Pub 78 certificate sealed (${a.award_number})`,
            detail: `${certs} total pre-grant certificates archived`,
            at: a.updated_at,
            when: formatShortDate(a.updated_at),
          })),
          span: 'FY2026',
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'site-visit-notes': {
      const completed = bundle.siteVisits.filter((v) => v.status === 'completed');
      return {
        syncedAtIso: latestIsoTimestamp(
          completed.map((v) => v.updated_at),
          ctx.baseSync,
        ),
        payload: {
          kind: 'feed',
          entries: completed.slice(0, 4).map((v) => ({
            id: v.id,
            title: v.visit_title,
            detail: v.shared_summary ?? v.location_label ?? 'Observation logged',
            at: v.updated_at,
            when: formatShortDate(v.updated_at),
          })),
          span: 'Q4',
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'fnd-upcoming-visit-docket': {
      const upcoming = bundle.siteVisits
        .filter((v) => v.status === 'proposed' || v.status === 'confirmed')
        .sort((a, b) => a.scheduled_start_at.localeCompare(b.scheduled_start_at));
      const entries = upcoming.slice(0, 4).map((v) => ({
        id: v.id,
        title: v.visit_title,
        date: v.scheduled_start_at.slice(0, 10),
        when: formatShortDate(v.scheduled_start_at),
        detail: v.location_label ?? v.status,
      }));
      return {
        syncedAtIso: latestIsoTimestamp(
          upcoming.map((v) => v.updated_at),
          ctx.baseSync,
        ),
        payload: {
          kind: 'calendar',
          week: buildWeekStrip(upcoming[0]?.scheduled_start_at ?? ctx.baseSync, entries),
          entries,
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'fnd-grantee-clarifications': {
      const threads = bundle.clarificationThreads;
      return {
        syncedAtIso: latestIsoTimestamp(
          threads.map((t) => t.last_message_at),
          ctx.baseSync,
        ),
        payload: {
          kind: 'actions',
          total: threads.length,
          unit: threads.length === 1 ? 'thread' : 'threads',
          items: threads.slice(0, 4).map((t) => ({
            id: t.id,
            title: t.subject,
            detail: `${t.messages.length} messages`,
            status: makeStencilStatus(
              t.status === 'resolved' || t.status === 'closed' ? 'Resolved' : 'Open',
              t.status === 'resolved' || t.status === 'closed' ? 'ok' : 'warn',
            ),
            iconName: 'MessageCircle',
          })),
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    default:
      return null;
  }
}

function buildCitationsAndReportsPayload(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
  resolved: StakeholderCardResolvedData,
  ctx: SyncCtx,
): { payload: StakeholderStencilPayload; syncedAtIso: string } | null {
  switch (card.key) {
    case 'inspect-citations': {
      const entries = (bundle.granteeProjections ?? []).flatMap((g) =>
        g.assertions.map((a) => ({
          id: a.id,
          title: `${a.field_key.replace(/_/g, ' ')} (${a.value_scalar ?? 'verified'})`,
          detail: a.verification_level.replace(/_/g, ' '),
          at: a.observed_at,
          when: formatShortDate(a.observed_at),
        })),
      );
      return {
        syncedAtIso: latestIsoTimestamp(
          [
            ...entries.map((e) => e.at),
            ...bundle.clarificationThreads.map((t) => t.last_message_at),
          ],
          ctx.roomSync ?? ctx.baseSync,
        ),
        payload: {
          kind: 'feed',
          entries: entries.slice(0, 4),
          span: 'Q4',
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'fnd-zero-pii-attestation':
      return {
        syncedAtIso: ctx.roomSync ?? ctx.baseSync,
        payload: {
          kind: 'figure',
          value: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
          status: makeStencilStatus('Isolated', 'ok'),
          line: resolved.subline,
        },
      };
    case 'fnd-outcome-cost-efficiency':
      return {
        syncedAtIso: latestIsoTimestamp([ctx.trancheSync, ctx.roomSync], ctx.baseSync),
        payload: {
          kind: 'figure',
          value: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
          status: makeStencilStatus('Verified', 'ok'),
          line: resolved.subline,
        },
      };
    case 'fnd-board-docket-pack': {
      const rec = bundle.submissions.filter(
        (s) => s.status === 'recommended' || s.status === 'approved',
      );
      return {
        syncedAtIso: latestIsoTimestamp(
          rec.map((s) => s.updated_at),
          ctx.baseSync,
        ),
        payload: {
          kind: 'checklist',
          done: rec.length,
          total: Math.max(rec.length, bundle.submissions.length),
          items: rec.slice(0, 4).map((s) => ({
            id: s.id,
            title: s.submission_title,
            state: 'done' as const,
            status: makeStencilStatus(formatCompactUsd(s.requested_amount_cents), 'ok'),
          })),
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    default:
      return null;
  }
}

export function buildFoundationMorePayloadAndSync(
  card: StakeholderCardDefinition,
  bundle: FoundationGmsLiveBundle,
  resolved: StakeholderCardResolvedData,
): { payload: StakeholderStencilPayload; syncedAtIso: string } | null {
  const baseSync = resolved.citation.syncedAtIso;
  const activeAwards = bundle.awards.filter((a) => a.status !== 'cancelled');
  const ctx: SyncCtx = {
    baseSync,
    awardSync: latestIsoOrNull(activeAwards.map((a) => a.updated_at)),
    trancheSync: latestIsoOrNull(bundle.tranches.map((t) => t.updated_at)),
    roomSync: latestIsoOrNull((bundle.granteeProjections ?? []).map((g) => g.projected_at)),
  };
  return (
    buildComplianceAndVisitPayload(card, bundle, ctx) ??
    buildCitationsAndReportsPayload(card, bundle, resolved, ctx)
  );
}
