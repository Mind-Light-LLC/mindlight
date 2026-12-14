/**
 * The Compliance workspace as one V8 grid of cards behind `verification.card_grid`:
 * one read through `CompliancePageDataProvider`, grounded faces for Obligations,
 * Verification, Go live, Where you operate, and Organization record (shown when
 * `orgRecordModelV2Enabled` is true), live Arrange mode with bottom tray, and URL
 * deep-link sync (`?tab=verification:<subTab>`, `?card=`).
 */
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { useSearchParams } from 'react-router';
import { WORKSPACE_HEADER_COPY } from '@config/workspaceHeaderCopy';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { workspaceAccentVars } from '@features/phil';
import {
  WorkspaceCardPage,
  cardRegistry,
  createSavedCardLayoutStore,
  readCardParam,
  v8Faces,
  writeCardParam,
  type CardLayoutStore,
  type CardModule,
  type CardRegistry,
  type CardViewer,
  type LayoutSeed,
} from '@features/widgets';
import { useMlScene } from '@hooks/useMlScene';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';
import { openMemoryHub } from '@lib/openMemoryHub';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import { obligationsFace } from './cards/obligationsFace';
import {
  ComplianceCardDoorsProvider,
  OBLIGATIONS_CARD,
  WHERE_YOU_OPERATE_CARD,
  isObligationsSubTab,
  type ComplianceCardDoors,
  type ObligationsSubTab,
} from './cards/postureCards';
import { GO_LIVE_CARD, ORGANIZATION_CARD, VERIFICATION_CARD } from './cards/trustAndRecordCards';
import { verificationFace } from './cards/verificationFace';
import { CompliancePageDataValue } from './data/compliancePageContext';
import type { CompliancePageData } from './data/compliancePageData';
import {
  CompliancePageDataProvider,
  useCompliancePageData,
} from './data/CompliancePageDataProvider';
import { complianceDeepLink } from './deepLinks';
import {
  buildComplianceCardBriefDraft,
  openComplianceSidePortalDraft,
} from './workbench/complianceSidePortalBridge';

export const COMPLIANCE_CARD_MODULES: readonly CardModule[] = [
  VERIFICATION_CARD,
  GO_LIVE_CARD,
  WHERE_YOU_OPERATE_CARD,
  OBLIGATIONS_CARD,
  ORGANIZATION_CARD,
];

export function visibleComplianceCardModules(orgRecordVisible: boolean): readonly CardModule[] {
  return COMPLIANCE_CARD_MODULES.filter((mod) =>
    mod.card.key === 'organization' ? orgRecordVisible : true,
  );
}

export function complianceCardRegistry(
  modules: readonly CardModule[] = COMPLIANCE_CARD_MODULES,
): CardRegistry {
  return cardRegistry('verification', modules);
}

export function askPhilAboutComplianceCard(module: CardModule, orgName?: string): void {
  const prompt = `What is on record for ${module.card.title} in Compliance, and what needs our attention?`;
  window.dispatchEvent(new CustomEvent('open-phil', { detail: { prompt } }));
  openComplianceSidePortalDraft(
    buildComplianceCardBriefDraft(module.card.key, module.card.title, orgName),
  );
}

export interface ComplianceCardPageProps {
  routeTabId?: string | null;
  orgName?: string;
  /** Optional layout store override for tests; defaults to `createSavedCardLayoutStore()`. */
  store?: CardLayoutStore;
  /** Optional pre-built page data for deterministic unit tests. */
  data?: CompliancePageData;
}

function CompliancePhilBrief() {
  const data = useCompliancePageData();
  const obligations = obligationsFace(data);
  if (obligations.state === 'loading') {
    return (
      <span data-testid="compliance-phil-brief">
        Checking your filing, restricted-fund, governance, and verification records.
      </span>
    );
  }
  if (obligations.state === 'failed') {
    return (
      <span role="alert" data-testid="compliance-phil-brief">
        Compliance obligations could not be checked right now. Try again on a card below.
      </span>
    );
  }
  if (obligations.state !== 'ready') return null;

  const ver = verificationFace(data);
  const attention =
    obligations.tally.notMet > 0 ? (
      <>
        , with <b>{`${obligations.tally.notMet} not met`}</b>
      </>
    ) : obligations.tally.comingDue > 0 ? (
      <>
        , with <b>{`${obligations.tally.comingDue} coming due`}</b>
      </>
    ) : obligations.tally.notChecked > 0 ? (
      <>
        , with <b>{`${obligations.tally.notChecked} not checked`}</b>
      </>
    ) : (
      ', with every checked obligation met'
    );

  return (
    <span data-testid="compliance-phil-brief">
      <b>{`${obligations.figure.value} of ${obligations.figure.of} obligations met`}</b>
      {attention}
      {ver.state === 'ready' ? (
        <>
          {' '}
          and <b>{ver.line}</b> on verification.
        </>
      ) : (
        '.'
      )}
    </span>
  );
}

function useComplianceOpenCard(registry: CardRegistry, routeTabId?: string | null) {
  const [params, setParams] = useSearchParams();
  const tabParam = params.get(DASHBOARD_TAB_PARAM);
  const link = complianceDeepLink(tabParam) ?? complianceDeepLink(routeTabId);
  const linkedCard = link && registry.modules.has(link.card) ? link.card : null;
  const cardFromUrl = readCardParam(params.toString());

  const [openCard, setOpenCardState] = useState<string | null>(
    () => cardFromUrl ?? linkedCard ?? null,
  );
  const [initialObligationsTab, setInitialObligationsTab] = useState<ObligationsSubTab>(() =>
    isObligationsSubTab(link?.tab) ? link.tab : 'filing',
  );
  const lastLinkRef = useRef(`${tabParam ?? ''}|${routeTabId ?? ''}`);

  useEffect(() => {
    const sig = `${tabParam ?? ''}|${routeTabId ?? ''}`;
    if (isObligationsSubTab(link?.tab)) {
      setInitialObligationsTab(link.tab);
    }
    if (cardFromUrl) {
      setOpenCardState(cardFromUrl);
      lastLinkRef.current = sig;
      return;
    }
    if (sig !== lastLinkRef.current) {
      lastLinkRef.current = sig;
      setOpenCardState(linkedCard);
    }
  }, [cardFromUrl, link?.tab, linkedCard, routeTabId, tabParam]);

  const setOpenCard = useCallback(
    (key: string | null) => {
      setOpenCardState(key);
      setParams(
        (prev) => {
          const next = new URLSearchParams(writeCardParam(prev.toString(), key));
          if (next.get(DASHBOARD_TAB_PARAM)?.includes(':')) {
            next.set(DASHBOARD_TAB_PARAM, 'verification');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  return { openCard, setOpenCard, initialObligationsTab };
}

function DataScope({ data, children }: { data?: CompliancePageData; children: ReactNode }) {
  if (data) return <CompliancePageDataValue value={data}>{children}</CompliancePageDataValue>;
  return <CompliancePageDataProvider>{children}</CompliancePageDataProvider>;
}

export function ComplianceCardPage(props: ComplianceCardPageProps) {
  const { routeTabId = null, orgName, store, data } = props;
  const { nonprofit, canManageOrganizationSettings, isOwner } = useWorkspaceData();
  const workspace = useWorkspace() as {
    userRole?: unknown;
    isPlatformAdmin?: boolean;
    isDemoMode?: boolean;
    orgRecordModelV2Enabled?: boolean;
    expandedStencilV8Enabled?: boolean;
    setDashboardTab?: (tabId: string) => void;
  } | null;
  const scene = useMlScene();

  const orgRecordVisible = data
    ? data.orgRecordVisible
    : workspace?.orgRecordModelV2Enabled === true;
  const nonprofitId = data
    ? data.nonprofitId
    : typeof nonprofit?.id === 'string'
      ? nonprofit.id
      : null;
  const resolvedOrgName =
    orgName ?? (typeof nonprofit?.name === 'string' ? nonprofit.name : 'Your organization');

  const role = typeof workspace?.userRole === 'string' ? workspace.userRole : null;
  const roleTier = getTeamRoleTier(role);
  const tier =
    workspace?.isPlatformAdmin === true || workspace?.isDemoMode === true
      ? 0
      : roleTier <= 6
        ? roleTier
        : canManageOrganizationSettings || isOwner
          ? 1
          : 99;
  const viewer = useMemo<CardViewer>(
    () => (role && roleTier <= 6 ? { tier, role } : { tier }),
    [role, roleTier, tier],
  );

  const modules = useMemo(() => visibleComplianceCardModules(orgRecordVisible), [orgRecordVisible]);
  const registry = useMemo(() => complianceCardRegistry(modules), [modules]);
  const seeds = useMemo<readonly LayoutSeed[]>(() => modules.map((mod) => mod.card.key), [modules]);
  const savedStore = useMemo(() => store ?? createSavedCardLayoutStore(), [store]);
  const { openCard, setOpenCard, initialObligationsTab } = useComplianceOpenCard(
    registry,
    routeTabId,
  );

  const onOpenSurface = useCallback(
    (target: string) => workspace?.setDashboardTab?.(target),
    [workspace],
  );
  const doors = useMemo<ComplianceCardDoors>(
    () => ({ initialObligationsTab, onOpenSurface }),
    [initialObligationsTab, onOpenSurface],
  );
  const handleAskPhil = useCallback(
    (mod: CardModule) => askPhilAboutComplianceCard(mod, resolvedOrgName),
    [resolvedOrgName],
  );

  const headerTools = (
    <>
      <span className={v8Faces.s}>{`${resolvedOrgName} · admins only`}</span>
      <button
        type="button"
        className={v8Faces.v8Btn}
        data-testid="compliance-audit-trail-btn"
        onClick={() => openMemoryHub('audit')}
      >
        Audit trail
      </button>
    </>
  );

  return (
    <div
      data-testid="compliance-card-page"
      style={workspaceAccentVars('verification', scene) as unknown as CSSProperties}
    >
      <DataScope data={data}>
        <ComplianceCardDoorsProvider value={doors}>
          <Suspense
            fallback={
              <div role="status" aria-busy="true" aria-label="Loading Compliance cards">
                <span className="sr-only">Loading Compliance cards</span>
              </div>
            }
          >
            <WorkspaceCardPage
              registry={registry}
              defaults={seeds}
              store={savedStore}
              orgKey={nonprofitId}
              viewer={viewer}
              label="Compliance cards"
              openCard={openCard}
              onOpenCardChange={setOpenCard}
              onAskPhil={handleAskPhil}
              title={WORKSPACE_HEADER_COPY.verification.title}
              subtitle={WORKSPACE_HEADER_COPY.verification.subtitle}
              freshnessLabel="Obligations checked"
              headerTools={headerTools}
              brief={<CompliancePhilBrief />}
              expandedStencil={workspace?.expandedStencilV8Enabled}
            />
          </Suspense>
        </ComplianceCardDoorsProvider>
      </DataScope>
    </div>
  );
}
