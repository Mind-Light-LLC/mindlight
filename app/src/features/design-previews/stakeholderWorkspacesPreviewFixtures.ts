import type {
  BilateralRelationshipKind,
  BilateralWorkspaceGrant,
  PrincipalMembership,
  StakeholderPrincipal,
  WorkspaceStakeholderKind,
} from '@api';
import {
  INERT_STAKEHOLDER_PRINCIPAL,
  type StakeholderPrincipalContextValue,
} from '@contexts/StakeholderPrincipalContext';

const RELATIONSHIP_BY_KIND: Readonly<Record<WorkspaceStakeholderKind, BilateralRelationshipKind>> =
  {
    nonprofit: 'board_fiduciary',
    board: 'board_fiduciary',
    foundation: 'foundation_grantee_room',
    corporate: 'corporate_csr_partner',
    donor: 'donor_stewardship',
    beneficiary: 'beneficiary_program_pass',
  };

export function toStakeholderPreviewRailTabKey(
  kind: WorkspaceStakeholderKind,
  roomKey: string,
): string {
  if (kind === 'nonprofit') {
    if (roomKey === 'financials') return 'finances';
    if (roomKey === 'verification') return 'compliance';
  }
  return roomKey;
}

export function buildStakeholderPreviewPrincipalContext(
  kind: WorkspaceStakeholderKind,
  orgName: string,
): StakeholderPrincipalContextValue {
  if (kind === 'nonprofit') return INERT_STAKEHOLDER_PRINCIPAL;
  const nowIso = '2026-12-10T18:00:00.000Z';
  const principalId = `prin-live-${kind}`;
  const targetNonprofitId = 'np-san-lorenzo-1';
  const principal: StakeholderPrincipal = {
    id: principalId,
    principalKind: kind,
    displayName: orgName,
    slug: `live-${kind}`,
    linkedNonprofitId: kind === 'board' ? targetNonprofitId : null,
    ein: kind === 'foundation' ? '94-1234567' : null,
    domain: 'mindlight.studio',
    metadata: {},
    createdBy: 'u-preview-1',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const membership: PrincipalMembership = {
    id: `mem-live-${kind}`,
    principalId,
    userId: 'u-preview-1',
    roleTier: 'owner',
    title: STAKEHOLDER_PREVIEW_META[kind].hatBadge,
    isDefault: true,
    status: 'active',
    createdAt: nowIso,
    principal,
  };
  const grant: BilateralWorkspaceGrant = {
    id: `grant-live-${kind}`,
    grantorNonprofitId: targetNonprofitId,
    granteePrincipalId: principalId,
    relationshipKind: RELATIONSHIP_BY_KIND[kind],
    grantedScopes: ['financials.summary', 'grants.milestones', 'compliance.read'],
    status: 'active',
    expiresAt: null,
    createdBy: 'u-preview-1',
    createdAt: nowIso,
  };
  return {
    ...INERT_STAKEHOLDER_PRINCIPAL,
    memberships: [membership],
    activeMembership: membership,
    activePrincipal: principal,
    principalKind: kind,
    activeRoleTier: 'owner',
    activeGrants: [grant],
    targetNonprofitId: null,
    workspaceScopeId: principalId,
    grantedScopes: grant.grantedScopes,
    isLoading: false,
    error: null,
  };
}

export interface StakeholderWorkspacePreviewMeta {
  readonly kind: WorkspaceStakeholderKind;
  readonly orgName: string;
  readonly roleLabel: string;
  readonly hatBadge: string;
  readonly defaultRoom: string;
  readonly philPrompt: string;
  readonly philAnswer: string;
}

export const STAKEHOLDER_PREVIEW_KINDS: readonly WorkspaceStakeholderKind[] = [
  'foundation',
  'nonprofit',
  'beneficiary',
  'donor',
  'corporate',
];

export const STAKEHOLDER_PREVIEW_META: Readonly<
  Record<WorkspaceStakeholderKind, StakeholderWorkspacePreviewMeta>
> = {
  foundation: {
    kind: 'foundation',
    orgName: 'East Bay Community Foundation',
    roleLabel: 'Elena Vance · Program Officer',
    hatBadge: 'Foundation',
    defaultRoom: 'home',
    philPrompt: 'Is San Lorenzo Family Help Center cleared for the $70,000 Tranche 2 release?',
    philAnswer:
      'Yes. Continuous Trust Clearance verified IRS 501(c)(3) Pub 78, OFAC SDN, and California AB 488 standing 18 minutes ago, and all 3 milestone clauses are cited to QuickBooks and audited program logs. Tranche 2 ($70,000) is staged for your verified sign-off.',
  },
  nonprofit: {
    kind: 'nonprofit',
    orgName: 'San Lorenzo Family Help Center',
    roleLabel: 'Christina Alvarez · Executive Director',
    hatBadge: 'Nonprofit',
    defaultRoom: 'home',
    philPrompt: 'Prepare our Q4 packet for East Bay Community Foundation and text me when staged.',
    philAnswer:
      'Staged your Q4 outcome and financial packet from QuickBooks FY26 books and verified pantry attendance. Because submitting a grant report is an Important Task under your org policy, I sent an SMS notification with a verified Mind Light link for final sign-off.',
  },
  beneficiary: {
    kind: 'beneficiary',
    orgName: 'Mind Light Household Pass',
    roleLabel: 'Household #4812 · Zero-PII Protected',
    hatBadge: 'Benefits Pass',
    defaultRoom: 'home',
    philPrompt: 'Move our Saturday pantry pickup to 10:30 AM and check our remaining balance.',
    philAnswer:
      'Updated your Saturday Express Bay pickup to 10:30 AM and refreshed your Apple Wallet pass. Your Mind Light Pass has $185.00 available across approved grocery and transit partners. Zero personal identifiers are shared with funders.',
  },
  donor: {
    kind: 'donor',
    orgName: 'Maya Patel · Individual Account',
    roleLabel: 'Donor & Volunteer · 3 Workspaces',
    hatBadge: 'Donor & Volunteer',
    defaultRoom: 'home',
    philPrompt: 'Send my 2026 tax receipt PDF and hold 2 Saturday pantry volunteer spots.',
    philAnswer:
      'Your consolidated IRS Pub 1771 tax receipt ($3,750 across 2 charities) is ready to download, and 2 Saturday morning pantry shifts are reserved on your Individual account with an Acme Corp $500 volunteer match staged.',
  },
  corporate: {
    kind: 'corporate',
    orgName: 'Acme Corp Social Impact',
    roleLabel: 'Marcus Chen · CSR Lead',
    hatBadge: 'Corporate CSR',
    defaultRoom: 'giving',
    philPrompt: 'Check AB 488 standing on all staged employee matches before Friday batch payout.',
    philAnswer:
      'All 14 recipient charities in Friday batch ($42,500 employee matches + 15 team volunteer holds) passed real-time IRS Pub 78, OFAC, and California AB 488 registry checks. Semantic schema translation to Workday CSR is ready for verified batch sign-off.',
  },
  board: {
    kind: 'board',
    orgName: 'San Lorenzo Board Fiduciary',
    roleLabel: 'David Kim · Board Treasurer',
    hatBadge: 'Board Seat',
    defaultRoom: 'home',
    philPrompt: 'Summarize unrestricted cash runway ahead of Thursday board meeting.',
    philAnswer:
      'Unrestricted operating reserve stands at 4.8 months ($192,400) per reconciled QuickBooks balances, with zero restricted grant commingling.',
  },
};

export function parseStakeholderPreviewKind(raw: string | null): WorkspaceStakeholderKind {
  if (
    raw === 'foundation' ||
    raw === 'nonprofit' ||
    raw === 'beneficiary' ||
    raw === 'donor' ||
    raw === 'corporate' ||
    raw === 'board'
  ) {
    return raw;
  }
  return 'foundation';
}
