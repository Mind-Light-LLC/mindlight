/**
 * The Programs page as one grid of cards, behind `programs.card_grid` (spec.md, "The
 * page"). `WorkspaceCardPage` renders the unified v8 header and lit-orb brief over one
 * read of the page's data, or switches into an active custom workspace when selected from
 * the rail. The open card lives in the `card` search parameter, and today's tab ids
 * (`programs:enrolled`, a route or `?tab=`) open the card whose pop-up holds that tab.
 */
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import ModuleAccessPrompt from '@components/ui/ModuleAccessPrompt';
import { SurfaceState } from '@components/ui/SurfaceState';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { DASHBOARD_TAB_ACCENTS, useWorkspacePhilSignals } from '@features/phil';
import {
  WorkspaceCardPage,
  cardRegistry,
  createSavedCardLayoutStore,
  renderBrief,
  useWorkspacePackPlan,
  v8Faces,
} from '@features/widgets';
import type {
  CardModule,
  CardRegistry,
  CardViewer,
  WorkspacePackStarterPlan,
} from '@features/widgets';
import { useMlScene } from '@hooks/useMlScene';
import { useResourceLimit } from '@hooks/useResourceLimit';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import {
  customWorkspacePageVars,
  inferWorkspaceVisualIdentity,
} from '@lib/workspaceVisualIdentity';
import { ProgramBlueprintSheet } from '../blueprint/ProgramBlueprintSheet';
import {
  PROGRAM_DRAFT_CONTRACT,
  type ProgramDraftPayload,
} from '../blueprint/programDraftContract';
import { programRecordToDraft } from '../blueprint/programRecordToDraft';
import { useProgramPhilActionHandoff } from '../hooks/useProgramPhilActionHandoff';
import { ProgramsPageDataProvider, useProgramsPageData } from './data/ProgramsPageDataProvider';
import type { ProgramsTabDoors } from './data/programsPageData';
import { cardForTabId } from './deepLinks';
import { PROGRAMS_CARD_MODULES, PROGRAMS_SEEDS, programsCardRegistry } from './registry';
import { CustomWorkspaceRecommendedStrip } from './workbench/CustomWorkspaceRecommendedStrip';
import { buildCustomWorkspaceStarterPlan } from './workbench/customWorkspaceStarterCards';
import { ProgramsPhilBrief } from './workbench/ProgramsPhilBrief';
import { buildProgramConnectedLinks, useProgramsOpenCard } from './workbench/programConnectedLinks';
import {
  buildProgramCardBriefDraft,
  openProgramSidePortalDraft,
} from './workbench/programSidePortalBridge';
import {
  readNonprofitMission,
  strProp,
  useCustomWorkspaceLayoutTools,
  useProgramsCustomWorkspace,
  type CustomWorkspace,
} from './workbench/useProgramsCustomWorkspace';
import { createWorkspacePageCardLayoutStore } from './workbench/workspacePageCardLayoutStore';

export interface ProgramsCardPageProps {
  /** The route's tab id, as the dashboard hands it to the tab page: `programs:enrolled`. */
  routeTabId?: string | null;
}

interface SheetState {
  open: boolean;
  editing: Record<string, unknown> | null;
  draft: ProgramDraftPayload | null;
}
const CLOSED: SheetState = { open: false, editing: null, draft: null };

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;

interface BodyProps {
  registry: CardRegistry;
  customRegistry: CardRegistry;
  viewer: CardViewer;
  nonprofitId: string;
  nonprofitRecord: unknown;
  openCard: string | null;
  onOpenCardChange: (key: string | null) => void;
  sheet: SheetState;
  onCloseSheet: () => void;
  onCreate: () => void;
  accent: string;
  customWs: CustomWorkspace | null;
  packPlan: WorkspacePackStarterPlan | null;
  expandedStencil: boolean;
}

function ProgramsCardPageBody(p: BodyProps) {
  const data = useProgramsPageData();
  const evening = useMlScene() === 'evening';
  const savedStore = useMemo(() => createSavedCardLayoutStore(), []);
  const customStore = useMemo(
    () =>
      createWorkspacePageCardLayoutStore({
        nonprofitId: p.nonprofitId,
        pageId: p.customWs?.pageId ?? null,
      }),
    [p.nonprofitId, p.customWs?.pageId],
  );
  const { isAtLimit } = useResourceLimit('programs', data.programs.length);
  const emptyDraft = useMemo(() => PROGRAM_DRAFT_CONTRACT.empty(), []);
  const handleAskPhil = useCallback(
    (module: CardModule) => {
      openProgramSidePortalDraft(buildProgramCardBriefDraft(module, data), () =>
        p.onOpenCardChange(null),
      );
    },
    [data, p],
  );
  const connectedLinks = useMemo(
    () => buildProgramConnectedLinks(data, p.viewer),
    [data, p.viewer],
  );
  const resolveConnectedLinks = useCallback(() => connectedLinks, [connectedLinks]);

  const orgName = strProp(p.nonprofitRecord, 'name');
  const orgMission = readNonprofitMission(p.nonprofitRecord);
  const orgCategory =
    strProp(p.nonprofitRecord, 'category') ?? strProp(p.nonprofitRecord, 'ntee_code');
  const programCategories = useMemo(
    () => data.programs.map((pr) => strProp(pr, 'category')).filter((c): c is string => Boolean(c)),
    [data.programs],
  );

  const customIdentity = useMemo(
    () =>
      p.customWs
        ? inferWorkspaceVisualIdentity(
            { name: p.customWs.label, orgName, orgMission, orgCategory },
            { iconId: p.customWs.iconId, colorId: p.customWs.colorId },
          )
        : null,
    [orgCategory, orgMission, orgName, p.customWs],
  );

  const starterPlan = useMemo(
    () =>
      p.customWs
        ? buildCustomWorkspaceStarterPlan(
            {
              workspaceName: p.customWs.label,
              orgName,
              orgMission,
              orgCategory,
              programCategories,
              programCount: data.programs.length,
              pendingFieldReportCount: data.fieldReports.count,
              hasActiveEnrollment: Boolean(data.activeEnrollment),
            },
            p.customRegistry,
          )
        : null,
    [
      data.activeEnrollment,
      data.fieldReports.count,
      data.programs.length,
      orgCategory,
      orgMission,
      orgName,
      p.customRegistry,
      p.customWs,
      programCategories,
    ],
  );

  const activePlan = p.packPlan ?? starterPlan;

  const { customOrgKey, layoutRev, placedCustomKeys, handleAddRecommendedCard } =
    useCustomWorkspaceLayoutTools({
      nonprofitId: p.nonprofitId,
      customWs: p.customWs,
      customStore,
      starterPlan: activePlan,
    });

  return (
    <>
      <Suspense
        fallback={<SurfaceState state="loading" shape="rows" lines={3} label="Loading Programs" />}
      >
        {p.customWs && activePlan && customIdentity ? (
          <div
            data-testid="custom-workspace-surface"
            data-custom-ws-accent="true"
            data-color-id={customIdentity.colorId}
            data-icon-id={customIdentity.iconId}
            style={customWorkspacePageVars(customIdentity.colorId, evening)}
          >
            <CustomWorkspaceRecommendedStrip
              scopeKey={customOrgKey}
              workspaceLabel={p.customWs.label}
              recommendations={activePlan.recommended}
              placedKeys={placedCustomKeys}
              onAddCard={handleAddRecommendedCard}
              onDraftWithPhil={() => window.dispatchEvent(new CustomEvent('ml-open-phil-island'))}
            />
            <WorkspaceCardPage
              key={`${p.customWs.id}:${layoutRev}`}
              registry={p.customRegistry}
              defaults={activePlan.seeds}
              store={customStore}
              orgKey={customOrgKey}
              viewer={p.viewer}
              label={`${p.customWs.label} cards`}
              openCard={p.openCard}
              onOpenCardChange={p.onOpenCardChange}
              onAskPhil={handleAskPhil}
              resolveConnectedLinks={resolveConnectedLinks}
              expandedStencil={p.expandedStencil}
              title={p.customWs.label}
              subtitle={activePlan.subtitle}
              freshnessLabel={p.packPlan ? undefined : 'Updated this morning'}
              brief={
                <span data-testid="programs-phil-sentence">
                  {p.packPlan ? renderBrief(activePlan.briefSentence) : activePlan.briefSentence}
                </span>
              }
            />
          </div>
        ) : (
          <WorkspaceCardPage
            registry={p.registry}
            defaults={PROGRAMS_SEEDS}
            store={savedStore}
            orgKey={p.nonprofitId}
            viewer={p.viewer}
            label="Programs cards"
            openCard={p.openCard}
            onOpenCardChange={p.onOpenCardChange}
            onAskPhil={handleAskPhil}
            resolveConnectedLinks={resolveConnectedLinks}
            expandedStencil={p.expandedStencil}
            title="Programs"
            subtitle="The work you deliver, and its public profile."
            topLeftAction={
              <button
                type="button"
                className={`${v8Faces.v8Btn} ${v8Faces.v8BtnPri}`}
                data-testid="programs-new-btn"
                onClick={p.onCreate}
              >
                + New program
              </button>
            }
            freshnessLabel="Rosters updated this morning"
            brief={<ProgramsPhilBrief />}
          />
        )}
      </Suspense>
      <ProgramBlueprintSheet
        open={p.sheet.open}
        onClose={p.onCloseSheet}
        mode={p.sheet.editing ? 'edit' : 'create'}
        initialDraft={p.sheet.draft ?? emptyDraft}
        nonprofitId={p.nonprofitId}
        programs={data.programs as unknown as Record<string, unknown>[]}
        isAtLimit={Boolean(isAtLimit)}
        roster={data.roster}
        onSave={data.bodies?.onSave}
        accent={p.accent}
      />
    </>
  );
}

export default function ProgramsCardPage({ routeTabId = null }: ProgramsCardPageProps) {
  const { nonprofit, refresh } = useWorkspaceData();
  const { expandedStencilV8Enabled, showPremiumModuleExplainer, userRole } = useWorkspace();
  const { tabSignals } = useWorkspacePhilSignals();
  const accent = DASHBOARD_TAB_ACCENTS['programs'];
  const programActivitySignal = tabSignals.programs ?? 0;
  const nonprofitId = typeof nonprofit?.id === 'string' ? nonprofit.id : '';
  const customWs = useProgramsCustomWorkspace(nonprofitId);
  const pack = useWorkspacePackPlan(customWs);
  const [crossCards, setCrossCards] = useState<readonly CardModule[]>([]);

  useEffect(() => {
    if (!customWs || crossCards.length > 0) return undefined;
    let cancelled = false;
    // eslint-disable-next-line no-restricted-syntax -- load cross-domain borrowed card specs lazily only when a custom workspace opens
    void import('./workbench/borrowedCrossDomainCards').then((mod) => {
      if (!cancelled) setCrossCards(mod.BORROWED_CROSS_DOMAIN_CARDS);
    });
    return () => {
      cancelled = true;
    };
  }, [crossCards.length, customWs]);

  const registry = useMemo(() => programsCardRegistry(), []);
  const customRegistry = useMemo(
    () =>
      crossCards.length > 0 || pack.modules.length > 0
        ? cardRegistry('programs', [...PROGRAMS_CARD_MODULES, ...crossCards, ...pack.modules])
        : registry,
    [crossCards, pack.modules, registry],
  );
  const activeRegistry = customWs ? customRegistry : registry;
  const { openCard, setOpenCard } = useProgramsOpenCard(activeRegistry, routeTabId);
  const role = typeof userRole === 'string' ? userRole : null;
  const viewer = useMemo<CardViewer>(() => ({ tier: getTeamRoleTier(role), role }), [role]);
  const [sheet, setSheet] = useState<SheetState>(CLOSED);

  const seed = (value: unknown) => {
    const record = asRecord(value);
    setSheet((prev) => ({ ...prev, draft: record ? programRecordToDraft(record) : null }));
  };
  const edit = (value: unknown) => setSheet((prev) => ({ ...prev, editing: asRecord(value) }));
  const show = (open: boolean) => setSheet((prev) => ({ ...prev, open }));
  const doors = useMemo<ProgramsTabDoors>(
    () => ({
      onCreate: (draft) =>
        setSheet({ open: true, editing: null, draft: draft ?? PROGRAM_DRAFT_CONTRACT.empty() }),
      onEdit: (program) => {
        const record = program as unknown as Record<string, unknown>;
        setSheet({ open: true, editing: record, draft: programRecordToDraft(record) });
      },
    }),
    [],
  );
  useProgramPhilActionHandoff({
    setActiveTab: (tab) => {
      const key = cardForTabId(tab);
      if (key && activeRegistry.modules.has(key)) setOpenCard(key);
    },
    setEditingProgram: edit,
    setSeedProgram: seed,
    setWizardOpen: show,
  });

  if (showPremiumModuleExplainer || !nonprofitId) {
    return (
      <ModuleAccessPrompt
        module="Programs"
        tagline="Plan programs, track outcomes, and tie spending to your mission."
        source="programs_demo"
      />
    );
  }

  return (
    <ProgramsPageDataProvider
      nonprofitId={nonprofitId}
      programActivitySignal={programActivitySignal}
      onRefresh={refresh}
      sheet={{
        editingProgram: sheet.editing,
        setWizardOpen: show,
        setEditingProgram: edit,
        setSeedProgram: seed,
      }}
      doors={doors}
    >
      <ProgramsCardPageBody
        registry={registry}
        customRegistry={customRegistry}
        viewer={viewer}
        nonprofitId={nonprofitId}
        nonprofitRecord={nonprofit}
        openCard={openCard}
        onOpenCardChange={setOpenCard}
        sheet={sheet}
        onCloseSheet={() => setSheet(CLOSED)}
        onCreate={doors.onCreate}
        accent={accent}
        customWs={customWs}
        packPlan={pack.plan}
        expandedStencil={Boolean(expandedStencilV8Enabled)}
      />
    </ProgramsPageDataProvider>
  );
}
