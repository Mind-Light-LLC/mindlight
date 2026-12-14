import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  STAKEHOLDER_CARD_CATALOG,
  findStakeholderRoom,
  roomsForStakeholder,
  type StakeholderCardDefinition,
  type TeamVolunteerShiftHold,
  type WorkspaceStakeholderKind,
} from '@api';
import { useToast } from '@components/ui/Toast';
import { useInV8DashboardFrame } from '@contexts/DashboardChromePrefsContext';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { mapPrincipalToPhilRole, useStakeholderPhilBridge } from '@features/phil';
import { useMlScene } from '@hooks/useMlScene';
import type { CardPopupFilter } from '../grid/cardCapture';
import v8Chrome from '../grid/v8Chrome.module.css';
import { StakeholderCardGridList } from './StakeholderCardGridList';
import { StakeholderRoomAgentStrip } from './StakeholderRoomAgentStrip';
import type { SideInspectorTab, StakeholderRelayEvent } from './StakeholderSideInspector';
import {
  StakeholderSurfaceModals,
  StakeholderSurfaceStatusView,
  resolveStakeholderDisciplineStyle,
} from './StakeholderSurfaceModals';
import {
  StakeholderRelayBanner,
  StakeholderSurfaceHeader,
  buildStakeholderTrayEntries,
  dispatchStakeholderEmptyAction,
} from './StakeholderSurfaceParts';
import {
  filterRoomCardsForWorkspace,
  isStakeholderWorkspaceEmptyByPolicy,
} from './stakeholderCardAllowlist';
import {
  deriveStakeholderCardData,
  useRoomCardArrangement,
  useStakeholderRoomData,
  type StakeholderRoomLiveBundle,
} from './useStakeholderRoomData';
import gridStyles from './stakeholderGrid.module.css';
import inspStyles from './stakeholderInspector.module.css';
import paletteStyles from './stakeholderPalette.module.css';

const styles = { ...gridStyles, ...inspStyles };

export interface StakeholderWorkspaceSurfaceProps {
  principalKind?: WorkspaceStakeholderKind;
  principalId?: string | null;
  workspaceScopeId?: string | null;
  targetNonprofitId?: string | null;
  orgName?: string | null;
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
  customWorkspaceId?: string | null;
  initialBundle?: Partial<StakeholderRoomLiveBundle>;
  testOrgPreviewSampleMode?: boolean;
  latestRecordUpdatedAtIso?: string;
  hideRoomNavigation?: boolean;
  expandedStencil?: boolean;
}

export function StakeholderWorkspaceSurface(
  props: StakeholderWorkspaceSurfaceProps,
): React.ReactElement {
  const ctx = useStakeholderPrincipal();
  const insideV8Frame = useInV8DashboardFrame();
  const hideRoomNavigation = props.hideRoomNavigation ?? insideV8Frame;
  const toast = useToast();
  const philBridge = useStakeholderPhilBridge();
  const mlScene = useMlScene();
  const surfaceRef = useRef<HTMLDivElement>(null);

  const kind: WorkspaceStakeholderKind = props.principalKind ?? ctx.principalKind ?? 'corporate';
  const principalId =
    props.principalId !== undefined ? props.principalId : (ctx.activePrincipal?.id ?? null);
  const targetNonprofitId =
    props.targetNonprofitId !== undefined ? props.targetNonprofitId : ctx.targetNonprofitId;
  const scopeId =
    props.workspaceScopeId !== undefined
      ? props.workspaceScopeId
      : (ctx.workspaceScopeId ?? principalId ?? 'scope-preview');
  const displayOrgName =
    props.orgName ?? ctx.activePrincipal?.displayName ?? STAKEHOLDER_CARD_CATALOG[kind].label;
  const philRole = mapPrincipalToPhilRole(kind, ctx.activeRoleTier ?? 'owner');

  const rooms = useMemo(() => roomsForStakeholder(kind), [kind]);
  const rawRoomKey = (props.activeTab ?? 'home').split(':')[0] || 'home';
  const catalogRoom = useMemo(
    () => findStakeholderRoom(kind, rawRoomKey) ?? rooms[0],
    [kind, rawRoomKey, rooms],
  );
  const activeRoom = useMemo(
    () => filterRoomCardsForWorkspace(kind, catalogRoom),
    [kind, catalogRoom],
  );
  const emptyByPolicy = isStakeholderWorkspaceEmptyByPolicy(kind);
  const hasCards = activeRoom.cards.length > 0;

  const { bundle, setBundle, loading, error, reload } = useStakeholderRoomData({
    principalKind: kind,
    principalId,
    workspaceScopeId: scopeId,
    targetNonprofitId,
    roomKey: activeRoom.key,
    customWorkspaceId: props.customWorkspaceId,
    initialBundle: props.initialBundle,
    testOrgPreviewSampleMode: props.testOrgPreviewSampleMode,
    displayOrgName,
  });

  const { visibleCards, hiddenCards, persistLayouts, updateCardLayout } = useRoomCardArrangement({
    scopeId,
    activeRoom,
    persistedLayouts: bundle.layouts,
    onNotify: toast,
  });

  const [arranging, setArranging] = useState(false);
  const [openCardKey, setOpenCardKey] = useState<string | null>(null);
  const [popupFilter, setPopupFilter] = useState<CardPopupFilter | undefined>(undefined);
  const [inspectorTab, setInspectorTab] = useState<SideInspectorTab>('records');
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [relayBanner, setRelayBanner] = useState<string | null>(null);

  useEffect(() => {
    setOpenCardKey(null);
    setPopupFilter(undefined);
  }, [activeRoom.key, kind, scopeId]);

  const disciplineStyle = useMemo(
    () =>
      resolveStakeholderDisciplineStyle({
        kind,
        roomKey: activeRoom.key,
        scene: mlScene,
        displayOrgName,
        customWorkspaceId: props.customWorkspaceId,
        customWorkspaces: bundle.customWorkspaces,
      }),
    [
      activeRoom.key,
      bundle.customWorkspaces,
      displayOrgName,
      kind,
      mlScene,
      props.customWorkspaceId,
    ],
  );
  const trayEntries = useMemo(
    () => buildStakeholderTrayEntries(hiddenCards, activeRoom.iconName),
    [activeRoom.iconName, hiddenCards],
  );
  const handleEmptyAction = useCallback(
    (actionTarget: string, card: StakeholderCardDefinition) =>
      dispatchStakeholderEmptyAction({
        actionTarget,
        card,
        displayOrgName,
        philBridge,
        setActiveTab: props.setActiveTab,
      }),
    [displayOrgName, philBridge, props.setActiveTab],
  );
  const handleHoldApproved = useCallback(
    (updated: TeamVolunteerShiftHold) =>
      setBundle((prev) => ({
        ...prev,
        shiftHolds: prev.shiftHolds.some((h) => h.id === updated.id)
          ? prev.shiftHolds.map((h) => (h.id === updated.id ? updated : h))
          : [updated, ...prev.shiftHolds],
      })),
    [setBundle],
  );
  const handleRelaySent = useCallback(
    (ev: StakeholderRelayEvent) =>
      setRelayBanner(`Connected Record Relay: "${ev.documentTitle}" sent to ${ev.destination}.`),
    [],
  );
  const openInspector = useCallback(
    (cardKey: string, tab: SideInspectorTab, target?: CardPopupFilter) => {
      setPopupFilter(target);
      setInspectorTab(tab);
      setOpenCardKey(cardKey);
    },
    [],
  );

  if (loading || error) {
    return (
      <StakeholderSurfaceStatusView
        loading={loading}
        errorMessage={error?.message}
        roomLabel={activeRoom.label}
        disciplineStyle={disciplineStyle}
        onRetry={reload}
      />
    );
  }

  const openCard = activeRoom.cards.find((c) => c.key === openCardKey) ?? null;
  const showSetup =
    hasCards &&
    !emptyByPolicy &&
    (activeRoom.key === 'home' || activeRoom.key === 'channels' || activeRoom.railOrder === 0) &&
    visibleCards.every((item) => deriveStakeholderCardData(item.definition, bundle).isEmpty);

  return (
    <div
      ref={surfaceRef}
      className={`${styles.surface} ${v8Chrome.scope} ${paletteStyles.palette}`}
      style={disciplineStyle}
      data-arranging={arranging ? 'true' : undefined}
      data-stakeholder-kind={kind}
      data-testid="stakeholder-workspace-surface"
    >
      <StakeholderSurfaceHeader
        kind={kind}
        activeRoom={activeRoom}
        rooms={rooms}
        showRoomNavigation={!hideRoomNavigation}
        showArrange={hasCards}
        arranging={arranging}
        onSelectRoom={(key) => props.setActiveTab?.(key)}
        onToggleArrange={() => setArranging((prev) => !prev)}
        onOpenPublishGrid={hasCards ? () => setPublishModalOpen(true) : undefined}
      />
      {!emptyByPolicy ? (
        <StakeholderRoomAgentStrip
          kind={kind}
          activeRoom={activeRoom}
          rooms={rooms}
          onSelectRoom={(key) => props.setActiveTab?.(key)}
        />
      ) : null}
      <StakeholderRelayBanner message={relayBanner} onDismiss={() => setRelayBanner(null)} />
      <StakeholderCardGridList
        kind={kind}
        roomLabel={activeRoom.label}
        roomIconName={activeRoom.iconName}
        emptyByPolicy={emptyByPolicy}
        visibleCards={visibleCards}
        bundle={bundle}
        latestRecordUpdatedAtIso={props.latestRecordUpdatedAtIso}
        arranging={arranging}
        philBridge={philBridge}
        onReload={reload}
        onOpenInspector={openInspector}
        onEmptyAction={handleEmptyAction}
        onChangeSpan={(k, s) => updateCardLayout(k, { sizeSpan: s }, `Resized card to ${s}.`)}
        onHideCard={(k) => updateCardLayout(k, { hidden: true }, 'Card moved to tray.')}
      />
      <StakeholderSurfaceModals
        kind={kind}
        scopeId={scopeId}
        targetNonprofitId={targetNonprofitId}
        testOrgPreviewSampleMode={props.testOrgPreviewSampleMode}
        emptyByPolicy={emptyByPolicy}
        showSetup={showSetup}
        orgProfileReady={Boolean(ctx.activePrincipal?.displayName)}
        philRole={philRole}
        displayOrgName={displayOrgName}
        activeRoom={activeRoom}
        bundle={bundle}
        visibleCards={visibleCards}
        trayEntries={trayEntries}
        surfaceRef={surfaceRef}
        arranging={arranging}
        openCard={openCard}
        inspectorTab={inspectorTab}
        popupFilter={popupFilter}
        publishModalOpen={publishModalOpen}
        expandedStencil={props.expandedStencil}
        latestRecordUpdatedAtIso={props.latestRecordUpdatedAtIso}
        onNotifySuccess={toast.success}
        onConnectIntegrations={() => props.setActiveTab?.('settings:integrations')}
        onPreviewCsv={() =>
          philBridge.openPhilCsvMapper({
            fileName: 'import.csv',
            headers: ['Organization', 'Amount', 'Date'],
            sampleRows: [],
          })
        }
        onUpdateCardLayout={updateCardLayout}
        onPersistLayouts={persistLayouts}
        onCloseArranging={() => setArranging(false)}
        onAskPhil={(prompt, cardKey) => philBridge.askPhilFromStakeholderSurface(prompt, cardKey)}
        onClosePopup={() => {
          setOpenCardKey(null);
          setPopupFilter(undefined);
        }}
        onSwitchCard={(k) => {
          setPopupFilter(undefined);
          setOpenCardKey(k);
        }}
        onHoldApproved={handleHoldApproved}
        onRelaySent={handleRelaySent}
        onOpenGridPublisher={() => {
          setOpenCardKey(null);
          setPublishModalOpen(true);
        }}
        onClosePublisher={() => setPublishModalOpen(false)}
        onPublished={(summary) => setRelayBanner(summary)}
      />
    </div>
  );
}
