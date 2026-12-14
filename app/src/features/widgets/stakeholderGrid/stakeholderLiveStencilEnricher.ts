/**
 * Post-projection enricher adding catalog-matching `StakeholderStencilPayload`,
 * accurate record `syncedAtIso`, and honest `not-connected` vs `empty` states
 * for fallback, shared, and partner live cards.
 * Zero `any`, zero em dashes, zero personal names in chart/pipeline/byStatus labels.
 */
import type { StakeholderCardDefinition } from '@api';
import type {
  StakeholderCardResolvedData,
  StakeholderRoomLiveBundle,
} from './stakeholderCardProjections';
import { latestIsoTimestamp, resolveHonestLiveCardState } from './stakeholderLiveStateResolver';
import { buildExtraFallbackStencil } from './stakeholderLiveStencilFallback';
import {
  buildWeekStrip,
  makeStencilNumber,
  makeStencilStatus,
  type StakeholderStencilPayload,
} from './stakeholderStencilModels';

const usd = (cents: number): string => `$${Math.round(cents / 100).toLocaleString('en-US')}`;

function buildFallbackStencil(
  card: StakeholderCardDefinition,
  bundle: StakeholderRoomLiveBundle,
  resolved: StakeholderCardResolvedData,
): { payload: StakeholderStencilPayload; syncedAtIso: string } | null {
  const baseSync = resolved.citation.syncedAtIso;

  switch (card.key) {
    case 'csr-pool': {
      if (!bundle.csrPolicy || bundle.csrPolicy.annual_pool_cents <= 0) return null;
      const pool = bundle.csrPolicy.annual_pool_cents;
      const dep = bundle.csrPolicy.deployed_cents;
      const rem = Math.max(0, pool - dep);
      const total = Math.max(1, rem + dep);
      return {
        syncedAtIso: bundle.csrPolicy.updated_at || baseSync,
        payload: {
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
          plotLabel: 'CSR pool breakdown',
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'shift-holds': {
      const holds = bundle.shiftHolds;
      if (holds.length === 0) return null;
      const entries = holds.slice(0, 4).map((h) => ({
        id: h.id,
        title: h.shift_title,
        date: h.shift_starts_at.slice(0, 10),
        when: `${h.spots_held} spots`,
        detail: usd(h.staged_grant_cents),
      }));
      return {
        syncedAtIso: latestIsoTimestamp(
          holds.map((h) => h.updated_at),
          baseSync,
        ),
        payload: {
          kind: 'calendar',
          week: buildWeekStrip(holds[0]?.shift_starts_at ?? baseSync, entries),
          entries,
          zeroLine: card.emptyState.sentence,
          actionLabel: 'Manage shifts',
        },
      };
    }
    case 'match-ledger':
    case 'needs-you': {
      const holds = bundle.shiftHolds;
      if (holds.length === 0) return null;
      const sync = latestIsoTimestamp(
        holds.map((h) => h.updated_at),
        baseSync,
      );
      return {
        syncedAtIso: sync,
        payload: {
          kind: 'actions',
          total: holds.length,
          unit: card.key === 'match-ledger' ? 'matches staged' : 'items awaiting',
          items: holds.slice(0, 4).map((h) => ({
            id: h.id,
            title: h.shift_title,
            detail: `${h.spots_held} spots · ${usd(h.staged_grant_cents)}`,
            status: makeStencilStatus(
              h.status === 'approved' ? 'Approved' : 'Staged',
              h.status === 'approved' ? 'ok' : 'warn',
            ),
            iconName: card.key === 'match-ledger' ? 'DollarSign' : 'ShieldCheck',
          })),
          zeroLine: card.emptyState.sentence,
          actionLabel: card.key === 'match-ledger' ? 'Review batch' : 'Review queue',
        },
      };
    }
    case 'rfp-list': {
      if (bundle.rfps.length === 0) return null;
      const openRfps = bundle.rfps.filter((r) => r.status === 'open');
      const reviewRfps = bundle.rfps.filter(
        (r) => r.status === 'reviewing' || r.status === 'draft',
      );
      const closedRfps = bundle.rfps.filter((r) => r.status === 'closed' || r.status === 'awarded');
      const openPool = openRfps.reduce((s, r) => s + r.total_pool_cents, 0);
      return {
        syncedAtIso: latestIsoTimestamp(
          bundle.rfps.map((r) => r.updated_at),
          baseSync,
        ),
        payload: {
          kind: 'pipeline',
          stages: [
            { id: 'open', label: 'Open', count: openRfps.length, amount: usd(openPool) },
            { id: 'review', label: 'Reviewing', count: reviewRfps.length },
            { id: 'closed', label: 'Awarded', count: closedRfps.length },
          ],
          line: resolved.subline,
          zeroLine: card.emptyState.sentence,
          actionLabel: 'Open calls',
        },
      };
    }
    case 'grantee-room': {
      const proj = bundle.granteeProjection;
      if (!proj?.financial_summary) return null;
      return {
        syncedAtIso: proj.projected_at || baseSync,
        payload: {
          kind: 'roster',
          total: 1,
          unit: 'grantee room',
          members: [
            {
              id: proj.grant_id,
              title: proj.financial_summary.nonprofit_name,
              detail: `${proj.assertions.length} assertions · FY${proj.financial_summary.fiscal_year}`,
              kind: 'organization',
              status: makeStencilStatus('Connected', 'ok'),
            },
          ],
          byStatus: [{ label: 'Connected', tone: 'ok', count: 1 }],
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'board-financials': {
      const fin = bundle.granteeProjection?.financial_summary;
      if (!fin) return null;
      const unres = fin.unrestricted_funds_cents;
      const res = fin.restricted_funds_cents;
      const total = Math.max(1, unres + res);
      return {
        syncedAtIso: bundle.granteeProjection?.projected_at || baseSync,
        payload: {
          kind: 'chart',
          headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
          line: resolved.subline,
          plot: {
            variant: 'donut',
            rings: [
              {
                id: 'unrestricted',
                label: 'Unrestricted',
                display: usd(unres),
                pct: Math.round((unres / total) * 100),
              },
              {
                id: 'restricted',
                label: 'Restricted',
                display: usd(res),
                pct: Math.round((res / total) * 100),
              },
            ],
          },
          plotLabel: 'Unrestricted vs restricted balance',
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'pass-balance': {
      if (bundle.passAllowances.length === 0) return null;
      return {
        syncedAtIso: latestIsoTimestamp(
          bundle.passAllowances.map((p) => p.updated_at),
          baseSync,
        ),
        payload: {
          kind: 'chart',
          headline: makeStencilNumber(resolved.headlineValue, resolved.headlineUnit),
          line: resolved.subline,
          plot: {
            variant: 'meters',
            rows: bundle.passAllowances.slice(0, 4).map((p) => ({
              id: p.id,
              label: p.program_label,
              display: `${usd(p.remaining_cents)} of ${usd(p.allowance_cents)}`,
              value: p.remaining_cents,
              max: Math.max(1, p.allowance_cents),
            })),
          },
          plotLabel: 'Mind Light Pass allowances',
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    case 'connections':
    case 'stakeholder-partners': {
      if (bundle.bilateralGrants.length === 0) return null;
      const activeCount = bundle.bilateralGrants.filter((g) => g.status === 'active').length;
      return {
        syncedAtIso: latestIsoTimestamp(
          bundle.bilateralGrants.map((g) => g.createdAt),
          baseSync,
        ),
        payload: {
          kind: 'roster',
          total: bundle.bilateralGrants.length,
          unit: bundle.bilateralGrants.length === 1 ? 'active room' : 'active rooms',
          members: bundle.bilateralGrants.slice(0, 5).map((g) => ({
            id: g.id,
            title: g.relationshipKind.replace(/_/g, ' '),
            detail: `${g.grantedScopes.length} scopes`,
            kind: 'organization',
            status: makeStencilStatus(
              g.status === 'active' ? 'Active' : g.status,
              g.status === 'active' ? 'ok' : 'quiet',
            ),
          })),
          byStatus: [
            { label: 'Active', tone: 'ok', count: activeCount || bundle.bilateralGrants.length },
          ],
          zeroLine: card.emptyState.sentence,
        },
      };
    }
    default:
      return null;
  }
}

export function enrichLiveStakeholderCardData(
  card: StakeholderCardDefinition,
  bundle: StakeholderRoomLiveBundle,
  resolved: StakeholderCardResolvedData,
): StakeholderCardResolvedData {
  if (resolved.isEmpty) {
    return resolveHonestLiveCardState(card, bundle, resolved);
  }
  if (resolved.stencilPayload) {
    return resolved;
  }
  const built =
    buildFallbackStencil(card, bundle, resolved) ??
    buildExtraFallbackStencil(card, bundle, resolved);
  if (!built) return resolved;
  return {
    ...resolved,
    stencilPayload: built.payload,
    citation: { ...resolved.citation, syncedAtIso: built.syncedAtIso },
  };
}
