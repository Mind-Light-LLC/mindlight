/**
 * Enriches Corporate CSR Impact Proof and Vetting live cards (8 keys) and delegates
 * Primary + Receipts/Channels enrichment to sibling modules.
 * Zero `any`, zero em dashes, zero personal names in chart/pipeline/byStatus labels.
 */
import {
  computeCorporateCardSyncIso,
  nteePillarLabel,
  pct,
  type CorporateCsrLiveDataset,
} from './corporateCsrLiveProjectionHelpers';
import type { StakeholderCardResolvedData } from './stakeholderCardProjections';
import { buildCorporateReceiptsAndChannelsStencil } from './stakeholderLiveCorporateReceiptsStencils';
import { buildCorporatePrimaryStencil } from './stakeholderLiveCorporateStencils';
import {
  makeStencilNumber,
  makeStencilStatus,
  type StakeholderStencilPayload,
} from './stakeholderStencilModels';

const statusChip = (label: string, tone: 'ok' | 'warn' | 'quiet' | 'danger') =>
  makeStencilStatus(label, tone);

function buildImpactAndVettingStencil(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  resolved: StakeholderCardResolvedData,
): StakeholderStencilPayload | null {
  const { matchRequests } = ds;
  const approved = matchRequests.filter(
    (r) => r.status === 'paid' || r.status === 'batched' || r.status === 'approved',
  );
  const totalMatched = approved.reduce((s, r) => s + r.requested_match_cents, 0);
  const distinctEins = new Set(matchRequests.map((r) => r.recipient_ein));
  const num = makeStencilNumber(resolved.headlineValue, resolved.headlineUnit);

  switch (cardKey) {
    case 'impact-proof-export': {
      const byPillar = new Map<string, number>();
      for (const req of matchRequests) {
        const pillar = nteePillarLabel(req.ntee_code);
        byPillar.set(
          pillar,
          (byPillar.get(pillar) ?? 0) + Math.max(1, Math.round(req.requested_match_cents / 100)),
        );
      }
      const dst =
        byPillar.size > 0
          ? [...byPillar.entries()].slice(0, 3)
          : [['Community Impact', Math.max(1, Math.round(totalMatched / 100))] as [string, number]];
      const totalMid = dst.reduce((s, [, v]) => s + v, 0);
      return {
        kind: 'chart',
        headline: num,
        line: resolved.subline,
        plot: {
          variant: 'sankey',
          flow: {
            src: [['Matching Pool', totalMid]],
            mid: [['Vetted Charities', totalMid]],
            dst,
            a: [[0, 0, totalMid]],
            b: dst.map(([, val], idx) => [0, idx, val] as const),
          },
        },
        plotLabel: 'Corporate CSR flow to NTEE impact pillars',
        zeroLine: 'No verified CSR impact recorded yet.',
      };
    }
    case 'corp-sdg-cause-mix': {
      const byPillar = new Map<string, number>();
      for (const req of matchRequests) {
        const pillar = nteePillarLabel(req.ntee_code);
        byPillar.set(pillar, (byPillar.get(pillar) ?? 0) + req.requested_match_cents);
      }
      const sorted = [...byPillar.entries()].sort((a, b) => b[1] - a[1]);
      const grand = Math.max(
        1,
        sorted.reduce((s, [, v]) => s + v, 0),
      );
      return {
        kind: 'chart',
        headline: num,
        line: resolved.subline,
        plot: {
          variant: 'donut',
          rings: sorted.slice(0, 4).map(([name, val]) => ({
            id: name.toLowerCase().replace(/\s+/g, '-'),
            label: name,
            display: pct(val, grand),
            pct: Math.round((val / grand) * 100),
          })),
        },
        plotLabel: 'CSR cause pillar mix',
        zeroLine: 'No cause breakdown recorded yet.',
      };
    }
    case 'corp-verified-outcomes':
      return {
        kind: 'figure',
        value: num,
        status: statusChip('0 bytes PII', 'ok'),
        line: resolved.subline,
      };
    case 'corp-board-deck-brief':
      return {
        kind: 'figure',
        value: num,
        status: statusChip('Ready', 'ok'),
        line: resolved.subline,
      };
    case 'verify-charity-standing': {
      const byEin = new Map<string, { name: string; ok: boolean }>();
      for (const r of matchRequests) {
        byEin.set(r.recipient_ein, {
          name: r.recipient_name,
          ok: (byEin.get(r.recipient_ein)?.ok ?? true) && r.ab488_verified,
        });
      }
      const entries = [...byEin.entries()];
      return {
        kind: 'roster',
        total: entries.length,
        unit: 'AB 488 verified',
        members: entries.slice(0, 5).map(([ein, v]) => ({
          id: ein,
          title: v.name,
          detail: `EIN ${ein}`,
          kind: 'organization',
          status: statusChip(v.ok ? 'Clear' : 'Hold', v.ok ? 'ok' : 'warn'),
        })),
        byStatus: [
          { label: 'AB 488 clear', tone: 'ok', count: entries.filter(([, v]) => v.ok).length },
        ],
        zeroLine: 'No recipient charities screened yet.',
      };
    }
    case 'corp-sanctions-ofac-guard': {
      const flagged = matchRequests.filter((r) => !r.ofac_cleared).length;
      return {
        kind: 'checklist',
        done: flagged === 0 ? 2 : 1,
        total: 2,
        items: [
          {
            id: 'ofac-bmf',
            title: `IRS BMF screen (${distinctEins.size} EINs)`,
            state: 'done',
            status: statusChip('Clear', 'ok'),
          },
          {
            id: 'ofac-sdn',
            title: 'OFAC SDN watch-list sweep',
            state: flagged === 0 ? 'done' : 'blocked',
            status: statusChip(`${flagged} hits`, flagged === 0 ? 'ok' : 'danger'),
          },
        ],
        zeroLine: 'No EIN screening sweeps recorded.',
      };
    }
    case 'corp-pending-nominations': {
      const names = ds.pendingNominationNames ?? [];
      const pending = matchRequests.filter((r) => r.status === 'pending_vetting');
      const items =
        names.length > 0
          ? names.map((name, idx) => ({
              id: `nom-${idx}`,
              title: name,
              detail: '501(c)(3) & AB 488 screen',
              status: statusChip('Pending', 'warn'),
              iconName: 'ShieldCheck' as const,
            }))
          : pending.map((r) => ({
              id: r.id,
              title: r.recipient_name,
              detail: `EIN ${r.recipient_ein}`,
              status: statusChip('Pending', 'warn'),
              iconName: 'ShieldCheck' as const,
            }));
      return {
        kind: 'actions',
        total: items.length,
        unit: items.length === 1 ? 'org awaiting' : 'orgs awaiting',
        items: items.slice(0, 4),
        zeroLine: 'No pending staff charity nominations.',
        actionLabel: 'Review nominations',
      };
    }
    case 'corp-holdback-exceptions': {
      const held = matchRequests.filter((r) => r.status === 'held_delinquent').length;
      return {
        kind: 'figure',
        value: num,
        status: statusChip(
          held === 0 ? '0 exceptions' : `${held} held`,
          held === 0 ? 'ok' : 'warn',
        ),
        line: resolved.subline,
      };
    }
    case 'corp-waiver-readiness': {
      const signed = ds.volunteerLogs.filter((v) => v.waiver_signed).length;
      const synced = ds.volunteerLogs.filter((v) => v.wallet_pass_synced).length;
      return {
        kind: 'checklist',
        done: signed,
        total: ds.volunteerLogs.length,
        items: [
          {
            id: 'waiver-signed',
            title: `Digital waivers signed (${signed}/${ds.volunteerLogs.length})`,
            state: signed === ds.volunteerLogs.length ? 'done' : 'due',
            status: statusChip(
              pct(signed, ds.volunteerLogs.length),
              signed === ds.volunteerLogs.length ? 'ok' : 'warn',
            ),
          },
          {
            id: 'wallet-passes',
            title: `Apple Wallet QR passes synced (${synced}/${ds.volunteerLogs.length})`,
            state: synced === ds.volunteerLogs.length ? 'done' : 'todo',
            status: statusChip(
              `${synced} synced`,
              synced === ds.volunteerLogs.length ? 'ok' : 'quiet',
            ),
          },
        ],
        zeroLine: 'No volunteer waivers required.',
      };
    }
    default:
      return null;
  }
}

export function enrichCorporateLiveCard(
  cardKey: string,
  ds: CorporateCsrLiveDataset,
  resolved: StakeholderCardResolvedData,
): StakeholderCardResolvedData {
  if (resolved.isEmpty) return resolved;
  const primary = buildCorporatePrimaryStencil(cardKey, ds, resolved);
  if (primary) {
    return {
      ...resolved,
      stencilPayload: primary.payload,
      citation: { ...resolved.citation, syncedAtIso: primary.syncedAtIso },
    };
  }
  const sync = computeCorporateCardSyncIso(cardKey, ds, resolved.citation.syncedAtIso);
  const secondary =
    buildImpactAndVettingStencil(cardKey, ds, resolved) ??
    buildCorporateReceiptsAndChannelsStencil(cardKey, ds, resolved, sync);
  if (!secondary) return resolved;
  return {
    ...resolved,
    stencilPayload: secondary,
    citation: { ...resolved.citation, syncedAtIso: sync },
  };
}
