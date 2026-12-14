import type {
  BeneficiaryPassAllowance,
  BilateralWorkspaceGrant,
  CorporateCsrPolicy,
  FoundationGrantRfp,
  GranteeRoomProjection,
  PrincipalMembership,
  StakeholderCardDefinition,
  StakeholderCardLayout,
  StakeholderCustomWorkspace,
  StakeholderStoreRow,
  TeamVolunteerShiftHold,
  WorkspaceStakeholderKind,
} from '@api';
import type { CardStale } from '../grid/CardFrame';
import type {
  StakeholderAllocationItem,
  StakeholderBarGroup,
  StakeholderDonutSlice,
} from './StakeholderCardCharts';
import {
  deriveCorporateCsrLiveCardData,
  type CorporateCsrLiveDataset,
} from './corporateCsrLiveProjections';
import {
  deriveFoundationLiveCardData,
  type FoundationGmsLiveBundle,
} from './foundationLiveProjections';
import { derivePartnerOrStoreCardData } from './stakeholderCardPartnerProjections';
import { latestIsoOrNull } from './stakeholderLiveStateResolver';
import { enrichLiveStakeholderCardData } from './stakeholderLiveStencilEnricher';
import type {
  StakeholderCardFrameState,
  StakeholderStencilPayload,
} from './stakeholderStencilModels';

export type { StakeholderCardFrameState, StakeholderStencilPayload };

export type StakeholderCardChartSpec =
  | { kind: 'donut'; slices: readonly StakeholderDonutSlice[]; ariaLabel: string }
  | { kind: 'bars'; groups: readonly StakeholderBarGroup[]; ariaLabel: string }
  | { kind: 'sparkline'; points: readonly number[]; ariaLabel: string }
  | { kind: 'allocation'; items: readonly StakeholderAllocationItem[] };

export interface StakeholderCardCitationSpec {
  citationToken: string;
  tableName: string;
  syncedAtIso: string;
  fields: ReadonlyArray<{ label: string; value: string }>;
}

export interface StakeholderCardResolvedData {
  isEmpty: boolean;
  headlineValue: string;
  headlineUnit: string;
  subline: string;
  provenanceBadge: string;
  chart: StakeholderCardChartSpec | null;
  citation: StakeholderCardCitationSpec;
  stagedShiftHold: TeamVolunteerShiftHold | null;
  activePassAllowance: BeneficiaryPassAllowance | null;
  stencilPayload?: StakeholderStencilPayload | null;
  cardState?: StakeholderCardFrameState;
  stale?: CardStale;
  notConnectedSource?: string;
  errorMessage?: string;
  onRetry?: () => void;
}

export interface StakeholderRoomLiveBundle {
  principalKind?: WorkspaceStakeholderKind;
  layouts: StakeholderCardLayout[];
  customWorkspaces: StakeholderCustomWorkspace[];
  storeRows: StakeholderStoreRow[];
  memberships: PrincipalMembership[];
  bilateralGrants: BilateralWorkspaceGrant[];
  csrPolicy: CorporateCsrPolicy | null;
  shiftHolds: TeamVolunteerShiftHold[];
  rfps: FoundationGrantRfp[];
  granteeProjection: GranteeRoomProjection | null;
  passAllowances: BeneficiaryPassAllowance[];
  foundationGms?: FoundationGmsLiveBundle | null;
  corporateCsr?: CorporateCsrLiveDataset | null;
  previewMetrics?: Readonly<Record<string, StakeholderCardResolvedData>>;
  latestRecordUpdatedAtIso?: string;
}

export const EMPTY_STAKEHOLDER_BUNDLE: StakeholderRoomLiveBundle = {
  layouts: [],
  customWorkspaces: [],
  storeRows: [],
  memberships: [],
  bilateralGrants: [],
  csrPolicy: null,
  shiftHolds: [],
  rfps: [],
  granteeProjection: null,
  passAllowances: [],
};

const usd = (cents: number): string => `$${Math.round(cents / 100).toLocaleString('en-US')}`;

const PROVENANCE_BY_BARREL: Readonly<Record<string, string>> = {
  '@api/clearinghouse': 'Verified ledger',
  '@api/stakeholderPrincipals': 'Partner stream',
  '@api/approvals': 'Coordinator signed',
  '@api/volunteers': 'Coordinator signed',
  '@api/donors': 'Verified ledger',
  '@api/finance': 'Verified ledger',
  '@api/grants': 'Partner stream',
  '@api/programs': 'Workspace record',
  '@api/stakeholderWorkspaces': 'Workspace record',
};

export function resolvePlainProvenanceLabel(card: StakeholderCardDefinition): string {
  return PROVENANCE_BY_BARREL[card.lineage.apiBarrel] ?? 'Verified record';
}

export function deriveStakeholderCardData(
  card: StakeholderCardDefinition,
  bundle: StakeholderRoomLiveBundle,
): StakeholderCardResolvedData {
  return enrichLiveStakeholderCardData(card, bundle, deriveStakeholderCardDataCore(card, bundle));
}

function deriveStakeholderCardDataCore(
  card: StakeholderCardDefinition,
  bundle: StakeholderRoomLiveBundle,
): StakeholderCardResolvedData {
  const badge = resolvePlainProvenanceLabel(card);
  const primaryTable = card.lineage.tables[0] ?? 'stakeholder_principals';
  const nowIso = '';
  const previewMetric = bundle.previewMetrics?.[card.key];
  const stagedHold =
    bundle.shiftHolds.find((h) => h.status === 'staged') ?? bundle.shiftHolds[0] ?? null;

  if (bundle.foundationGms && (bundle.principalKind === 'foundation' || !bundle.principalKind)) {
    const foundationBundle: FoundationGmsLiveBundle = {
      ...bundle.foundationGms,
      rfps: bundle.foundationGms.rfps.length > 0 ? bundle.foundationGms.rfps : bundle.rfps,
      granteeProjections:
        bundle.foundationGms.granteeProjections &&
        bundle.foundationGms.granteeProjections.length > 0
          ? bundle.foundationGms.granteeProjections
          : bundle.granteeProjection
            ? [bundle.granteeProjection]
            : [],
    };
    const liveFoundation = deriveFoundationLiveCardData(card, foundationBundle);
    if (
      !liveFoundation.isEmpty ||
      (liveFoundation.cardState === 'not-connected' && !previewMetric)
    ) {
      return liveFoundation;
    }
  }

  if (bundle.corporateCsr && (bundle.principalKind === 'corporate' || !bundle.principalKind)) {
    const partnerOutcomesUpdatedAt =
      bundle.corporateCsr.partnerOutcomesUpdatedAt ??
      latestIsoOrNull([
        bundle.granteeProjection?.projected_at,
        ...bundle.bilateralGrants.map((g) => g.createdAt),
      ]) ??
      undefined;
    const corporateDataset: CorporateCsrLiveDataset = {
      ...bundle.corporateCsr,
      policy: bundle.corporateCsr.policy ?? bundle.csrPolicy,
      shiftHolds: bundle.shiftHolds.length > 0 ? bundle.shiftHolds : bundle.corporateCsr.shiftHolds,
      ...(partnerOutcomesUpdatedAt ? { partnerOutcomesUpdatedAt } : {}),
    };
    const liveCorporate = deriveCorporateCsrLiveCardData(card.key, corporateDataset);
    if (
      liveCorporate &&
      (!liveCorporate.isEmpty || (liveCorporate.cardState === 'not-connected' && !previewMetric))
    ) {
      return liveCorporate;
    }
  }

  if (card.key === 'csr-pool' && bundle.csrPolicy && bundle.csrPolicy.annual_pool_cents > 0) {
    const pool = bundle.csrPolicy.annual_pool_cents;
    const dep = bundle.csrPolicy.deployed_cents;
    const rem = Math.max(0, pool - dep);
    return {
      isEmpty: false,
      headlineValue: usd(rem),
      headlineUnit: `${bundle.csrPolicy.match_ratio.toFixed(1)}x match`,
      subline: `${usd(dep)} deployed of ${usd(pool)} annual pool`,
      provenanceBadge: 'Verified ledger',
      chart: {
        kind: 'donut',
        ariaLabel: 'CSR pool breakdown',
        slices: [
          { label: 'Available', value: rem, displayValue: usd(rem) },
          { label: 'Deployed', value: dep, displayValue: usd(dep) },
        ],
      },
      citation: {
        citationToken: `csr_policy:${bundle.csrPolicy.id}`,
        tableName: 'corporate_csr_policies',
        syncedAtIso: bundle.csrPolicy.updated_at,
        fields: [
          { label: 'Annual pool', value: usd(pool) },
          { label: 'Match ratio', value: `${bundle.csrPolicy.match_ratio}x` },
        ],
      },
      stagedShiftHold: stagedHold,
      activePassAllowance: null,
    };
  }

  if (
    (card.key === 'shift-holds' || card.key === 'match-ledger' || card.key === 'needs-you') &&
    bundle.shiftHolds.length > 0
  ) {
    const spots = bundle.shiftHolds.reduce((s, h) => s + h.spots_held, 0);
    const grant = bundle.shiftHolds.reduce((s, h) => s + h.staged_grant_cents, 0);
    return {
      isEmpty: false,
      headlineValue: card.key === 'match-ledger' ? usd(grant) : String(spots),
      headlineUnit: card.key === 'match-ledger' ? 'staged match' : 'spots held',
      subline: `${bundle.shiftHolds.length} team shift ${bundle.shiftHolds.length === 1 ? 'hold' : 'holds'}`,
      provenanceBadge: card.key === 'needs-you' ? 'Coordinator signed' : 'Verified ledger',
      chart:
        card.key === 'match-ledger'
          ? {
              kind: 'bars',
              ariaLabel: 'Staged match velocity',
              groups: bundle.shiftHolds.slice(0, 5).map((h, i) => ({
                label: `S${i + 1}`,
                primary: Math.max(1, Math.round(h.staged_grant_cents / 100)),
                secondary: h.spots_held * 100,
              })),
            }
          : {
              kind: 'allocation',
              items: bundle.shiftHolds.slice(0, 3).map((h) => ({
                label: h.shift_title,
                current: h.spots_held,
                max: Math.max(h.spots_held, 20),
                formatted: `${h.spots_held} spots (${usd(h.staged_grant_cents)})`,
              })),
            },
      citation: {
        citationToken: `shift_hold:${stagedHold?.id ?? 'active'}`,
        tableName: 'team_volunteer_shift_holds',
        syncedAtIso: stagedHold?.updated_at ?? nowIso,
        fields: [
          { label: 'Shift', value: stagedHold?.shift_title ?? 'Team shift' },
          { label: 'Staged match', value: usd(grant) },
        ],
      },
      stagedShiftHold: stagedHold,
      activePassAllowance: null,
    };
  }

  const partnerMatch = derivePartnerOrStoreCardData(card, bundle, nowIso);
  if (partnerMatch) return partnerMatch;

  if (previewMetric) return previewMetric;

  return {
    isEmpty: true,
    headlineValue: '',
    headlineUnit: '',
    subline: '',
    provenanceBadge: badge,
    chart: null,
    citation: {
      citationToken: `${card.key}:empty`,
      tableName: primaryTable,
      syncedAtIso: nowIso,
      fields: [
        { label: 'Card', value: card.title },
        { label: 'Status', value: 'Confirmed empty (0 records)' },
      ],
    },
    stagedShiftHold: null,
    activePassAllowance: null,
  };
}
