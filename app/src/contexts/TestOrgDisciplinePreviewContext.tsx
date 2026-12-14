/**
 * Test-Organization Six-Discipline Switcher Preview Context (`D-2026-10-06a`).
 * Strictly gated to the Mind Light test nonprofit; inert for all customer nonprofits.
 * Zero `any`, zero em dashes.
 */
import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type {
  BilateralRelationshipKind,
  BilateralWorkspaceGrant,
  PrincipalMembership,
  StakeholderPrincipal,
  WorkspaceStakeholderKind,
} from '@api';
import { isTestNonprofit } from '@data/dev_test_nonprofit';
import {
  StakeholderPrincipalOverrideProvider,
  useStakeholderPrincipal,
  type StakeholderPrincipalContextValue,
} from './StakeholderPrincipalContext';

export interface TestOrgDisciplineItem {
  readonly index: number;
  readonly kind: WorkspaceStakeholderKind;
  readonly shortLabel: string;
  readonly fullLabel: string;
  readonly previewOrgName: string;
  readonly specHex: string;
  readonly philBadge: string;
  readonly desktopCardCount: number;
  readonly mobileActionCount: number;
}

export const TEST_ORG_DISCIPLINE_ITEMS: readonly TestOrgDisciplineItem[] = [
  {
    index: 1,
    kind: 'nonprofit',
    shortLabel: 'Charities',
    fullLabel: 'Charities (Nonprofit Staff and EDs)',
    previewOrgName: 'Mind Light Test Nonprofit',
    specHex: '#ebc969',
    philBadge: 'Phil: Nonprofit ED',
    desktopCardCount: 31,
    mobileActionCount: 4,
  },
  {
    index: 2,
    kind: 'board',
    shortLabel: 'Board',
    fullLabel: 'Board Members (Fiduciary Oversight)',
    previewOrgName: 'Mind Light Fiduciary Board',
    specHex: '#6ee7b7',
    philBadge: 'Phil: Board Fiduciary',
    desktopCardCount: 21,
    mobileActionCount: 4,
  },
  {
    index: 3,
    kind: 'foundation',
    shortLabel: 'Foundations',
    fullLabel: 'Foundations (Grantmakers and Program Officers)',
    previewOrgName: 'Pacific Horizon Foundation',
    specHex: '#c084fc',
    philBadge: 'Phil: Foundation Officer',
    desktopCardCount: 26,
    mobileActionCount: 3,
  },
  {
    index: 4,
    kind: 'corporate',
    shortLabel: 'Corporate',
    fullLabel: 'Corporate (CSR, Matching, and Volunteering)',
    previewOrgName: 'Bay Area Civic Partners CSR',
    specHex: '#fb923c',
    philBadge: 'Phil: Corporate CSR',
    desktopCardCount: 28,
    mobileActionCount: 3,
  },
  {
    index: 5,
    kind: 'donor',
    shortLabel: 'Donors & Volunteers',
    fullLabel: 'Donors and Individual Volunteers',
    previewOrgName: 'Alex Rivera (Supporter)',
    specHex: '#7dd3fc',
    philBadge: 'Phil: Personal Supporter',
    desktopCardCount: 19,
    mobileActionCount: 4,
  },
  {
    index: 6,
    kind: 'beneficiary',
    shortLabel: 'Beneficiaries',
    fullLabel: 'Beneficiaries (Households and Community Members)',
    previewOrgName: 'Mind Light Household Pass #4812',
    specHex: '#5eead4',
    philBadge: 'Phil: Mind Light Pass',
    desktopCardCount: 19,
    mobileActionCount: 4,
  },
];

const RELATIONSHIP_BY_KIND: Readonly<Record<WorkspaceStakeholderKind, BilateralRelationshipKind>> =
  {
    nonprofit: 'board_fiduciary',
    board: 'board_fiduciary',
    foundation: 'foundation_grantee_room',
    corporate: 'corporate_csr_partner',
    donor: 'donor_stewardship',
    beneficiary: 'beneficiary_program_pass',
  };

const SCOPES_BY_KIND: Readonly<Record<WorkspaceStakeholderKind, readonly string[]>> = {
  nonprofit: ['financials.read', 'grants.read', 'donors.read', 'programs.read', 'compliance.read'],
  board: ['financials.read', 'compliance.read', 'governance.read', 'audit_log.read'],
  foundation: ['financials.summary', 'grants.milestones', 'compliance.read', 'citations.read'],
  corporate: ['csr.matching', 'volunteers.shifts', 'compliance.ab488', 'receipts.read'],
  donor: ['giving.self', 'volunteers.self', 'receipts.self', 'impact.summary'],
  beneficiary: ['pass.self', 'pantry.self', 'appointments.self', 'documents.self'],
};

export function isTestNonprofitDisciplinePreviewAllowed(params: {
  nonprofitId: string | null | undefined;
  nonprofitSlug?: string | null;
  killSwitchDisabled?: boolean;
}): boolean {
  if (params.killSwitchDisabled) return false;
  const id = typeof params.nonprofitId === 'string' ? params.nonprofitId.trim() : '';
  const slug = typeof params.nonprofitSlug === 'string' ? params.nonprofitSlug.trim() : '';
  return isTestNonprofit(id) || (slug.length > 0 && isTestNonprofit(slug));
}

export interface TestOrgDisciplinePreviewContextValue {
  readonly enabled: boolean;
  readonly activeDiscipline: WorkspaceStakeholderKind;
  readonly charityGridMode: boolean;
  readonly sampleDataEnabled: boolean;
  readonly selectDiscipline: (kind: WorkspaceStakeholderKind) => void;
  readonly setCharityGridMode: (enabled: boolean) => void;
  readonly setSampleDataEnabled: (enabled: boolean) => void;
}

const noop = () => undefined;

const INERT_PREVIEW: TestOrgDisciplinePreviewContextValue = Object.freeze({
  enabled: false,
  activeDiscipline: 'nonprofit',
  charityGridMode: false,
  sampleDataEnabled: false,
  selectDiscipline: noop,
  setCharityGridMode: noop,
  setSampleDataEnabled: noop,
});

const TestOrgDisciplinePreviewContext =
  createContext<TestOrgDisciplinePreviewContextValue>(INERT_PREVIEW);

export function useTestOrgDisciplinePreview(): TestOrgDisciplinePreviewContextValue {
  return useContext(TestOrgDisciplinePreviewContext);
}

function buildSynthesizedPrincipalValue(params: {
  base: StakeholderPrincipalContextValue;
  kind: WorkspaceStakeholderKind;
  nonprofitId: string;
  nonprofitName: string | null;
  userId: string | null;
}): StakeholderPrincipalContextValue {
  const { base, kind, nonprofitId, nonprofitName, userId } = params;
  const item =
    TEST_ORG_DISCIPLINE_ITEMS.find((d) => d.kind === kind) ?? TEST_ORG_DISCIPLINE_ITEMS[0];
  const nowIso = '2026-12-06T18:00:00.000Z';
  const principalId = `test-preview-principal-${kind}`;
  const displayName =
    kind === 'nonprofit' ? (nonprofitName ?? item.previewOrgName) : item.previewOrgName;

  const principal: StakeholderPrincipal = {
    id: principalId,
    principalKind: kind,
    displayName,
    slug: `preview-${kind}`,
    linkedNonprofitId: kind === 'nonprofit' || kind === 'board' ? nonprofitId : null,
    ein: kind === 'nonprofit' ? '94-3910422' : null,
    domain: 'mindlight.studio',
    metadata: { testOrgPreview: true },
    createdBy: userId,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const membership: PrincipalMembership = {
    id: `test-preview-membership-${kind}`,
    principalId,
    userId: userId ?? 'test-preview-user',
    roleTier: 'owner',
    title: item.shortLabel,
    isDefault: true,
    status: 'active',
    createdAt: nowIso,
    principal,
  };

  const scopes = [...SCOPES_BY_KIND[kind]];
  const grant: BilateralWorkspaceGrant = {
    id: `test-preview-grant-${kind}`,
    grantorNonprofitId: nonprofitId,
    granteePrincipalId: principalId,
    relationshipKind: RELATIONSHIP_BY_KIND[kind],
    grantedScopes: scopes,
    status: 'active',
    expiresAt: null,
    createdBy: userId,
    createdAt: nowIso,
  };

  return {
    ...base,
    memberships: base.memberships.length > 0 ? base.memberships : [membership],
    activeMembership: membership,
    activePrincipal: principal,
    principalKind: kind,
    activeRoleTier: 'owner',
    activeGrants: [grant],
    targetNonprofitId: nonprofitId,
    workspaceScopeId: nonprofitId,
    grantedScopes: scopes,
    isLoading: false,
    error: null,
  };
}

export function TestOrgDisciplinePreviewProvider({
  enabled,
  realNonprofitId,
  nonprofitName = null,
  userId = null,
  onResetTab,
  children,
}: {
  enabled: boolean;
  realNonprofitId: string | null;
  nonprofitName?: string | null;
  userId?: string | null;
  onResetTab?: (tab: string) => void;
  children: React.ReactNode;
}) {
  const outerStakeholder = useStakeholderPrincipal();
  const [activeDiscipline, setActiveDiscipline] = useState<WorkspaceStakeholderKind>('nonprofit');
  const [charityGridMode, setCharityGridMode] = useState(false);
  const [sampleDataEnabled, setSampleDataEnabled] = useState(true);

  const selectDiscipline = useCallback(
    (next: WorkspaceStakeholderKind) => {
      setActiveDiscipline(next);
      if (next !== 'nonprofit') setCharityGridMode(false);
      onResetTab?.('home');
    },
    [onResetTab],
  );

  const previewValue = useMemo<TestOrgDisciplinePreviewContextValue>(() => {
    if (!enabled || !realNonprofitId) return INERT_PREVIEW;
    return {
      enabled: true,
      activeDiscipline,
      charityGridMode,
      sampleDataEnabled,
      selectDiscipline,
      setCharityGridMode,
      setSampleDataEnabled,
    };
  }, [
    activeDiscipline,
    charityGridMode,
    enabled,
    realNonprofitId,
    sampleDataEnabled,
    selectDiscipline,
  ]);

  const shouldOverride =
    Boolean(enabled && realNonprofitId) && (activeDiscipline !== 'nonprofit' || charityGridMode);

  const effectivePrincipalValue = useMemo(() => {
    if (!shouldOverride || !realNonprofitId) return outerStakeholder;
    return buildSynthesizedPrincipalValue({
      base: outerStakeholder,
      kind: activeDiscipline,
      nonprofitId: realNonprofitId,
      nonprofitName,
      userId,
    });
  }, [activeDiscipline, nonprofitName, outerStakeholder, realNonprofitId, shouldOverride, userId]);

  if (!enabled || !realNonprofitId) return <>{children}</>;

  return (
    <TestOrgDisciplinePreviewContext.Provider value={previewValue}>
      <StakeholderPrincipalOverrideProvider value={effectivePrincipalValue}>
        {children}
      </StakeholderPrincipalOverrideProvider>
    </TestOrgDisciplinePreviewContext.Provider>
  );
}
