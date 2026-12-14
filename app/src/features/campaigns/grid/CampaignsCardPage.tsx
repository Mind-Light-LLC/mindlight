/**
 * Campaigns as one page of workspace cards, behind `campaigns.card_grid`: Raised toward
 * goal, Gift range, Case builder, Quiet phase, and Timeline. Draws on `WorkspaceCardPage`
 * on `page: 'campaigns'` with saved card layouts, Arrange mode, and Campaigns blue accent vars,
 * while old tab links (`?tab=campaigns:timeline`, `routeTabId`) open the matching pop-up.
 */
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import ModuleAccessPrompt from '@components/ui/ModuleAccessPrompt';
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
import { useResourceLimit } from '@hooks/useResourceLimit';
import { useStripeCheckout } from '@hooks/useStripeCheckout';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import { CampaignBlueprintSheet } from '../blueprint/CampaignBlueprintSheet';
import { useOrgUnderstanding } from '../blueprint/useOrgUnderstanding';
import { hasCampaignAdaptiveBlueprintCapability } from '@contexts/workspaceDarkCapabilities';
import CampaignDocumentEditor from '../document-editor/CampaignDocumentEditor';
import type { CampaignDoc, NonprofitDoc } from '../document-editor/campaign-document-editor/types';
import { useCampaignsLogic } from '../hooks/useCampaignsLogic';
import { CAMPAIGNS_CARD_MODULES } from './cards/campaignsCards';
import {
  CampaignsCardHostProvider,
  useCampaignCreationHandoffs,
  type CampaignBodyRecord,
  type CampaignsCardHostValue,
} from './cards/campaignsCardHost';
import { raisedFace } from './cards/raisedFace';
import { CampaignsPageDataProvider, useCampaignsPageData } from './data/CampaignsPageDataProvider';
import type { CampaignsPageData } from './data/campaignsPageData';
import { cardForTabId } from './deepLinks';
import {
  buildCampaignCardAskPhilDraft,
  openCampaignSidePortalDraft,
} from './workbench/campaignSidePortalBridge';

export { CAMPAIGNS_CARD_MODULES };

export const CAMPAIGNS_SEEDS: readonly LayoutSeed[] = CAMPAIGNS_CARD_MODULES.map((m) => m.card.key);
export const campaignsCardRegistry = (): CardRegistry =>
  cardRegistry('campaigns', CAMPAIGNS_CARD_MODULES);

export function askPhilAboutCampaignCard(
  module: CardModule,
  data?: CampaignsPageData | null,
): void {
  const prompt = `Where does our campaign stand on ${module.card.title}, and what needs attention next?`;
  window.dispatchEvent(new CustomEvent('open-phil', { detail: { prompt } }));
  openCampaignSidePortalDraft(buildCampaignCardAskPhilDraft(module, data));
}

export interface CampaignsCardPageProps {
  setActiveTab?: (tabId: string) => void;
  routeTabId?: string | null;
  store?: CardLayoutStore;
  now?: Date;
}

function useOpenCampaignsCard(registry: CardRegistry, routeTabId: string | null | undefined) {
  const [params, setParams] = useSearchParams();
  const openCard = readCardParam(params.toString());
  const tabParam = params.get(DASHBOARD_TAB_PARAM);
  const linked = cardForTabId(tabParam) ?? cardForTabId(routeTabId);
  const applied = useRef<string | null>(null);
  const setOpenCard = useCallback(
    (key: string | null) =>
      setParams((prev) => new URLSearchParams(writeCardParam(prev.toString(), key)), {
        replace: true,
      }),
    [setParams],
  );
  useEffect(() => {
    const link = `${tabParam ?? ''}|${routeTabId ?? ''}`;
    if (applied.current === link) return;
    applied.current = link;
    if (!linked || openCard || !registry.modules.has(linked)) return;
    setParams(
      (prev) => {
        const next = new URLSearchParams(writeCardParam(prev.toString(), linked));
        if (tabParam?.includes(':')) next.set(DASHBOARD_TAB_PARAM, 'campaigns');
        return next;
      },
      { replace: true },
    );
  }, [linked, openCard, registry, routeTabId, setParams, tabParam]);
  return { openCard, setOpenCard };
}

function CampaignsBrief() {
  const data = useCampaignsPageData();
  if (data.reads.campaigns.state === 'loading') {
    return <span data-testid="campaigns-brief">Loading your campaigns and gift totals.</span>;
  }
  if (data.reads.campaigns.state === 'failed') {
    return (
      <span role="alert" data-testid="campaigns-brief">
        Your campaigns could not load right now.
      </span>
    );
  }
  if (!data.campaign) {
    return (
      <span data-testid="campaigns-brief">
        Start a campaign to track gifts, pledges, your case for support, and phases in one place.
      </span>
    );
  }
  const raised = raisedFace(data);
  const summary =
    raised.state === 'ready' ? `${raised.headline}. ${raised.line}` : 'Reading gifts and pledges.';
  return (
    <span data-testid="campaigns-brief">
      <b>{`${data.campaign.name}:`}</b> {summary}
    </span>
  );
}

function GroundedCampaignsCardPage(props: {
  registry: CardRegistry;
  savedStore: CardLayoutStore;
  nonprofitId: string;
  viewer: CardViewer;
  expandedStencil: boolean;
  openCard: string | null;
  setOpenCard: (key: string | null) => void;
  onNewCampaign: () => void;
}) {
  const data = useCampaignsPageData();
  const handleAskPhil = useCallback(
    (module: CardModule) => askPhilAboutCampaignCard(module, data),
    [data],
  );
  return (
    <WorkspaceCardPage
      registry={props.registry}
      defaults={CAMPAIGNS_SEEDS}
      store={props.savedStore}
      orgKey={props.nonprofitId}
      viewer={props.viewer}
      expandedStencil={props.expandedStencil}
      label="Campaigns cards"
      openCard={props.openCard}
      onOpenCardChange={props.setOpenCard}
      onAskPhil={handleAskPhil}
      title="Campaigns"
      subtitle="Goals, pledges, your case for support, and campaign phases."
      topLeftAction={
        <button
          type="button"
          className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
          data-testid="campaigns-new-btn"
          onClick={props.onNewCampaign}
        >
          <Plus size={15} aria-hidden="true" /> New campaign
        </button>
      }
      freshnessLabel="Campaigns synced"
      brief={<CampaignsBrief />}
    />
  );
}

export default function CampaignsCardPage({
  setActiveTab = () => undefined,
  routeTabId = null,
  store: storeProp,
  now,
}: CampaignsCardPageProps) {
  const { nonprofit, team } = useWorkspaceData();
  const { isDemoMode, showPremiumModuleExplainer, userRole, expandedStencilV8Enabled } =
    useWorkspace() as {
      isDemoMode?: boolean;
      showPremiumModuleExplainer?: boolean;
      userRole?: unknown;
      expandedStencilV8Enabled?: boolean;
    };
  const nonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : '';
  const planType = typeof nonprofit?.plan_type === 'string' ? nonprofit.plan_type : 'free';
  const role = typeof userRole === 'string' ? userRole : null;
  const viewer = useMemo<CardViewer>(() => ({ tier: getTeamRoleTier(role), role }), [role]);
  const savedStore = useMemo(() => storeProp ?? createSavedCardLayoutStore(), [storeProp]);
  const registry = useMemo(() => campaignsCardRegistry(), []);
  const { openCard, setOpenCard } = useOpenCampaignsCard(registry, routeTabId);
  const scene = useMlScene();
  const [documentCampaign, setDocumentCampaign] = useState<CampaignBodyRecord | null>(null);
  const [seedCampaign, setSeedCampaign] = useState<Record<string, unknown> | null>(null);

  const logic = useCampaignsLogic(nonprofit, setActiveTab, planType);
  const rawCampaigns = logic.campaigns as unknown as CampaignBodyRecord[];
  const selectedBody = (logic.selectedCampaign as CampaignBodyRecord | null) ?? null;
  const activeCount = rawCampaigns.filter((c) => !String(c.id ?? '').startsWith('mock')).length;
  const { canCreate } = useResourceLimit('campaigns', activeCount);
  const { redirectToCheckout } = useStripeCheckout(nonprofitId || undefined);

  const handleNewCampaign = useCallback(() => {
    setSeedCampaign(null);
    if (logic.userPermissions.canCreateCampaigns && !canCreate && !isDemoMode) {
      setOpenCard(null);
      void redirectToCheckout('pro');
      return;
    }
    setOpenCard(null);
    logic.handleNewCampaign();
  }, [canCreate, isDemoMode, logic, redirectToCheckout, setOpenCard]);

  useEffect(() => {
    if ((logic.modalOpen || documentCampaign) && openCard) {
      setOpenCard(null);
    }
  }, [documentCampaign, logic.modalOpen, openCard, setOpenCard]);

  useCampaignCreationHandoffs({
    setEditingCampaign: logic.setEditingCampaign,
    setSeedCampaign,
    setModalOpen: logic.setModalOpen,
  });

  const adaptiveBlueprintEnabled = hasCampaignAdaptiveBlueprintCapability(nonprofitId);
  const { understanding: orgUnderstanding, requestLiveDraft } = useOrgUnderstanding(
    nonprofitId,
    adaptiveBlueprintEnabled,
    {
      nonprofit: (nonprofit as unknown as Record<string, unknown>) ?? null,
      campaigns: rawCampaigns as Array<Record<string, unknown>>,
    },
  );

  const hostValue: CampaignsCardHostValue = {
    now: now ?? new Date(),
    planType,
    nonprofit: (nonprofit as unknown as Record<string, unknown>) ?? null,
    rawCampaigns,
    selectedCampaign: selectedBody,
    setSelectedCampaign: (next) => logic.setSelectedCampaign((next ?? null) as never),
    userPermissions: logic.userPermissions,
    onNewCampaign: handleNewCampaign,
    onEditCampaign: (c) => {
      setOpenCard(null);
      setSeedCampaign(null);
      logic.handleEdit(c);
    },
    onViewGrants: (c) => {
      setOpenCard(null);
      logic.handleViewGrants(c);
    },
    onArchive: (c) => void logic.handleArchive(c),
    onDelete: (c) => void logic.handleDelete(c),
    onOpenDocument: (c) => {
      setOpenCard(null);
      setDocumentCampaign(c);
    },
    onRecordPledge: () => {
      setOpenCard(null);
      setActiveTab('donors');
    },
    onOpenCard: (key) => setOpenCard(key),
  };

  if (showPremiumModuleExplainer || !nonprofitId) {
    return (
      <ModuleAccessPrompt
        module="Campaigns"
        tagline="Run pledges, prospect tracking, and your case for support from one workspace."
        source="campaigns_demo"
      />
    );
  }

  return (
    <div
      data-testid="campaigns-card-page"
      style={workspaceAccentVars('campaigns', scene) as unknown as CSSProperties}
    >
      <CampaignsPageDataProvider
        nonprofitId={nonprofitId}
        planType={planType}
        campaignId={selectedBody ? String(selectedBody.id) : null}
      >
        <CampaignsCardHostProvider value={hostValue}>
          <Suspense
            fallback={
              <div role="status" aria-busy="true" aria-label="Loading Campaigns">
                <span className="sr-only">Loading Campaigns</span>
              </div>
            }
          >
            <GroundedCampaignsCardPage
              registry={registry}
              savedStore={savedStore}
              nonprofitId={nonprofitId}
              viewer={viewer}
              expandedStencil={Boolean(expandedStencilV8Enabled)}
              openCard={openCard}
              setOpenCard={setOpenCard}
              onNewCampaign={handleNewCampaign}
            />
          </Suspense>
        </CampaignsCardHostProvider>
      </CampaignsPageDataProvider>
      <CampaignBlueprintSheet
        open={logic.modalOpen}
        onClose={() => {
          logic.setModalOpen(false);
          logic.setEditingCampaign(null);
          setSeedCampaign(null);
        }}
        campaign={(logic.editingCampaign as Record<string, unknown> | null) ?? null}
        seedCampaign={seedCampaign}
        campaigns={rawCampaigns as Array<Record<string, unknown>>}
        orgUnderstanding={orgUnderstanding}
        onRequestDraft={adaptiveBlueprintEnabled ? requestLiveDraft : undefined}
        onSave={logic.handleSaveCampaign}
        teamMembers={(team ?? []).map((m) => ({
          id: String(m.profile_id || m.id),
          name: m.profiles?.full_name || 'Staff Member',
          role: m.job_title || m.role,
        }))}
      />
      {documentCampaign ? (
        <CampaignDocumentEditor
          campaign={documentCampaign as unknown as CampaignDoc}
          nonprofit={(nonprofit as unknown as NonprofitDoc) ?? undefined}
          onClose={() => setDocumentCampaign(null)}
        />
      ) : null}
    </div>
  );
}
