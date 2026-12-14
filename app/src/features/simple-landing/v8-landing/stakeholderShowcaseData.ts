import {
  ROLE_DOOR_DESCRIPTORS,
  STAKEHOLDER_CARD_CATALOG,
  findStakeholderRoom,
  inferCsvStore,
  resolveRoomLayout,
  roomsForStakeholder,
  type CardSizeSpan,
  type CatalogIconName,
  type CsvStoreInference,
  type ResolvedRoomCard,
  type StakeholderCardDefinition,
  type StakeholderRoomDefinition,
  type WorkspaceStakeholderKind,
} from '@api';
import type { CanonicalIntakeDomain, StagedActionEnvelope } from '@features/phil';
import { brand, workspaceAccent } from '@styles/palette';
import { lookupShowcaseMetric } from './stakeholderShowcaseMetrics';

export type NonDefaultStakeholderKind = Exclude<WorkspaceStakeholderKind, 'nonprofit'>;
export type ShowcaseChartKind = 'donut' | 'bars' | 'sparkline' | 'meters';

export interface ShowcaseRoleTab {
  kind: WorkspaceStakeholderKind;
  label: string;
  iconName: 'Building2' | 'ShieldCheck' | 'Landmark' | 'Briefcase' | 'Heart' | 'CreditCard';
  accent: string;
  ctaLabel: string;
  signupHref: string;
}

export interface ShowcaseSeriesPoint {
  label: string;
  value: number;
  formatted: string;
}

export interface ShowcaseCardMetric {
  stat: string;
  unit: string;
  pill: string;
  pillTone: 'ok' | 'warn';
  summary: string;
  chartKind: ShowcaseChartKind;
  series: readonly ShowcaseSeriesPoint[];
  workbenchCols: readonly [string, string, string];
  workbenchRows: readonly (readonly [string, string, string])[];
  citationToken: string;
  citationTable: string;
  citationFields: ReadonlyArray<{ label: string; value: string }>;
  stagedAction: StagedActionEnvelope;
}

export interface ShowcaseRoleProfile {
  kind: NonDefaultStakeholderKind;
  principalName: string;
  principalSub: string;
  scopeBadge: string;
  philPlaceholder: string;
  philAnswer: string;
  philCitations: readonly string[];
  sampleCsv: string;
  csvDomain: CanonicalIntakeDomain;
}

export const STAKEHOLDER_SHOWCASE_TABS: readonly ShowcaseRoleTab[] = [
  {
    kind: 'nonprofit',
    label: 'Nonprofit',
    iconName: 'Building2',
    accent: brand.gold,
    ctaLabel: 'Start as Nonprofit',
    signupHref: '/onboarding',
  },
  {
    kind: 'board',
    label: 'Board Member',
    iconName: 'ShieldCheck',
    accent: workspaceAccent.team,
    ctaLabel: 'Start as Board Member',
    signupHref: '/create-account?type=board',
  },
  {
    kind: 'foundation',
    label: 'Foundation',
    iconName: 'Landmark',
    accent: workspaceAccent.grants,
    ctaLabel: 'Start as Foundation',
    signupHref: '/create-account?type=foundation',
  },
  {
    kind: 'corporate',
    label: 'Corporate Impact',
    iconName: 'Briefcase',
    accent: workspaceAccent.campaigns,
    ctaLabel: 'Start as Corporate Impact',
    signupHref: '/create-account?type=corporate',
  },
  {
    kind: 'donor',
    label: 'Donor & Volunteer',
    iconName: 'Heart',
    accent: workspaceAccent.donors,
    ctaLabel: 'Start as Donor & Volunteer',
    signupHref: '/create-account?type=donor',
  },
  {
    kind: 'beneficiary',
    label: 'Mind Light Pass',
    iconName: 'CreditCard',
    accent: workspaceAccent.programs,
    ctaLabel: 'Start as Mind Light Pass',
    signupHref: '/create-account?type=beneficiary',
  },
];

export const SHOWCASE_ROLE_PROFILES: Readonly<
  Record<NonDefaultStakeholderKind, ShowcaseRoleProfile>
> = {
  board: {
    kind: 'board',
    principalName: 'Oak Street Board Seat',
    principalSub: 'Board Treasurer · 2 active board hats',
    scopeBadge: ROLE_DOOR_DESCRIPTORS.board.label,
    philPlaceholder: 'Ask Phil about cash runway, restricted reserves, or Q4 board votes...',
    philAnswer:
      'Oak Street holds $412,400 across 3 funds (6.4 months runway). Releasing $48,000 from the Pantry Reserve keeps unrestricted liquidity above the 90-day board floor.',
    philCitations: ['grant:mlf-2026-014', 'assertion:runway-q4'],
    sampleCsv:
      'Resolution,Amount,Owner,Status\nQ4 Pantry Reserve Release,$48000,Board Treasurer,Staged\nFY2026 Audit Engagement,$14500,Audit Chair,Approved\nConflict Disclosures,$0,Board Secretary,Verified',
    csvDomain: 'grants',
  },
  foundation: {
    kind: 'foundation',
    principalName: 'Bay Area Civic Foundation',
    principalSub: 'Program Officer · 14 Grantee Rooms',
    scopeBadge: ROLE_DOOR_DESCRIPTORS.foundation.label,
    philPlaceholder: 'Ask Phil across live grantee rooms or open RFP pools...',
    philAnswer:
      '14 of 14 Bay Area Resilience grantees hold current California AB 488 standing. Oak Street served 184 households/wk in Q3 against a 160-household target.',
    philCitations: ['rfp:resilience-2027', 'grantee:oak-street-q3'],
    sampleCsv:
      'Grantee,Award,Deadline,Status\nOak Street Community Services,$75000,2026-12-15,Active\nEast Bay Youth Arts,$50000,2026-12-20,Active\nHarbor Housing Collective,$100000,2027-01-10,Reviewing',
    csvDomain: 'grants',
  },
  corporate: {
    kind: 'corporate',
    principalName: 'Acme Cloud Impact',
    principalSub: 'CSR & Employee Giving · AB 488 Verified',
    scopeBadge: ROLE_DOOR_DESCRIPTORS.corporate.label,
    philPlaceholder: 'Ask Phil to stage a team volunteer shift hold and matching grant...',
    philAnswer:
      '15 Saturday Pantry spots are held with Oak Street Community Services alongside a $2,500 1:1 team match. California AB 488 good-standing check passed.',
    philCitations: ['hold:sat-pantry-15', 'policy:acme-csr-2026'],
    sampleCsv:
      'TeamVolunteer,Email,Hours,MatchAmount\nJordan Patel,jordan@mindlight.studio,4,$400\nElena Rostova,elena@mindlight.studio,4,$400\nMarcus Vance,marcus@mindlight.studio,6,$600',
    csvDomain: 'volunteers',
  },
  donor: {
    kind: 'donor',
    principalName: 'Maya Lin',
    principalSub: 'Personal Giving & Verified Hours · Oakland, CA',
    scopeBadge: ROLE_DOOR_DESCRIPTORS.donor.label,
    philPlaceholder: 'Ask Phil for your consolidated 2026 tax receipts or verified hours...',
    philAnswer:
      'You contributed $4,800 across 3 California 501(c)(3) organizations in 2026 (100% receipted) and logged 28 nonprofit-verified volunteer hours.',
    philCitations: ['donation:gift-2026-118', 'hours:vol-oak-028'],
    sampleCsv:
      'DonorName,Email,GrossAmount,ReceivedDate\nMaya Lin,maya@mindlight.studio,$2400,2026-10-15\nMaya Lin,maya@mindlight.studio,$1500,2026-11-02\nMaya Lin,maya@mindlight.studio,$900,2026-11-28',
    csvDomain: 'donations',
  },
  beneficiary: {
    kind: 'beneficiary',
    principalName: 'Mind Light Pass #4821',
    principalSub: 'Zero-PII Program Allowance · Sponsor Verified',
    scopeBadge: ROLE_DOOR_DESCRIPTORS.beneficiary.label,
    philPlaceholder: 'Ask Phil where your grocery and transit pass is accepted...',
    philAnswer:
      'Your pass has $150.00 available for Grocery, Transit, and Utility merchants through month-end. Zero residential address, SSN, or case notes are stored on your card.',
    philCitations: ['pass:allowance-4821', 'scope:zero-pii-v1'],
    sampleCsv:
      'Category,Allowance,Remaining,Status\nGrocery Merchants,$100,$100,Active\nRegional Transit,$50,$50,Active\nUtility Assistance,$0,$0,Eligible',
    csvDomain: 'donations',
  },
};

export function getShowcaseMetric(
  role: NonDefaultStakeholderKind,
  cardKey: string,
): ShowcaseCardMetric {
  return lookupShowcaseMetric(role, cardKey);
}

const SHOWCASE_HOME_FEATURED_KEYS: Readonly<Record<NonDefaultStakeholderKind, readonly string[]>> =
  {
    board: ['board-financials', 'board-approvals', 'inspect-audit-log'],
    foundation: ['rfp-list', 'grantee-room'],
    corporate: ['match-ledger', 'impact-proof-export', 'shift-holds'],
    donor: ['my-hours', 'download-tax-receipts', 'donor-imessage-commands'],
    beneficiary: [
      'pantry-slot-reservation',
      'household-document-vault',
      'ben-transit-voucher-ride',
    ],
  };

export function buildShowcaseRoomCards(
  role: NonDefaultStakeholderKind,
  roomKey: string,
  spanOverrides: Readonly<Record<string, CardSizeSpan>>,
  customRooms: readonly StakeholderRoomDefinition[],
): ResolvedRoomCard[] {
  const catalogEntry = STAKEHOLDER_CARD_CATALOG[role];
  const targetRoom =
    customRooms.find((r) => r.key === roomKey) ??
    findStakeholderRoom(role, roomKey) ??
    catalogEntry.primaryRooms[0] ??
    null;
  if (!targetRoom) return [];

  const mergedCards: StakeholderCardDefinition[] = [...targetRoom.cards];
  if (roomKey === 'home') {
    const featured = new Set(SHOWCASE_HOME_FEATURED_KEYS[role]);
    for (const r of roomsForStakeholder(role)) {
      for (const c of r.cards) {
        if (featured.has(c.key) && !mergedCards.some((existing) => existing.key === c.key)) {
          mergedCards.push(c);
        }
      }
    }
  }

  const persisted = mergedCards
    .filter((c) => spanOverrides[c.key] !== undefined)
    .map((c, idx) => ({
      cardKey: c.key,
      sizeSpan: spanOverrides[c.key] ?? c.defaultSpan,
      positionIndex: idx,
      hidden: false,
    }));

  return resolveRoomLayout({ ...targetRoom, cards: mergedCards }, persisted);
}

export function createCustomShowcaseRoom(
  label: string,
  sourceMode: 'describe' | 'csv',
  iconName: CatalogIconName = 'Sparkles',
): StakeholderRoomDefinition {
  const cleanLabel = label.trim() || 'Custom Tracker';
  const slug =
    cleanLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'custom-room';
  return {
    key: `custom-${slug}`,
    label: cleanLabel,
    iconName,
    railGroup: 'primary',
    railOrder: 50,
    cards: [
      {
        key: 'custom-workspaces',
        title: cleanLabel,
        defaultSpan: sourceMode === 'csv' ? '4x1' : '2x1',
        source:
          sourceMode === 'csv'
            ? 'Imported via CSV Store with typed column inference'
            : 'Composed by Phil from closed V8 parts',
        lineage: STAKEHOLDER_CARD_CATALOG.board.primaryRooms[2].cards[0].lineage,
        emptyState: {
          heading: cleanLabel,
          sentence: 'Rows added to this workspace stay scoped to your principal.',
          actionLabel: 'Add row',
          actionTarget: `genesis:${sourceMode}`,
        },
      },
    ],
  };
}

export function runCsvStorePreview(csvText: string): CsvStoreInference {
  return inferCsvStore(csvText);
}
