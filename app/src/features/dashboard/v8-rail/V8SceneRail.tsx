import { Suspense, lazy, useContext, useEffect, useMemo, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { isDashboardStakeholderKind, resolveWorkspaceScope, type PrincipalMembership } from '@api';
import { WORKSPACE_NAV_PILLS, useWorkspacePhilSignals } from '@features/phil';
import { useOrgFeatureFlag } from '@features/feature-flags';
import type { SceneRailProps } from '../v2/DashboardFrame/components/SceneRail';
import { resolveConnectedTabFallbackBadge } from '../v2/DashboardFrame/constants';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { useMlScene } from '@hooks/useMlScene';
import { useRailToolkit } from '../RailToolkitCustomizer';
import { resolveRailPillTargetTab } from '../railToolkitLayout';
import type { NewWorkspaceCreateAppearance } from './NewWorkspaceSheet';
import { useGenesisCreate } from './genesis/useGenesisCreate';
import { GhostRailEntry, useRailWorkspacePreview } from './GhostRailEntry';
import { useV8RailFooter } from './V8RailFooter';
import {
  V8RailHeaderIdentity,
  V8RailMoreSection,
  V8RailNewWorkspaceButton,
  V8RailPillButton,
  type RailRenderablePill,
} from './V8RailPillButton';
import type { RailContextTarget } from './V8WorkspaceContextMenu';
import {
  publishCustomWorkspaceMeta,
  readOrgMissionSignal,
  strField,
  useSyncedCustomWorkspaces,
} from './useSyncedCustomWorkspaces';
import { prefetchV8WorkspacePage } from './v8CardPrefetch';
import {
  PHONE_NAV_ID,
  V8_PRIMARY_IDS,
  publishCustomWorkspace,
  resolveOrgLogoUrl,
  useConnectedToolsList,
  useV8RailCollapsed,
} from './v8RailHelpers';
import { resolveV8RailCatalog } from './v8StakeholderRailModel';
import v8Styles from './v8Rail.module.css';

type IdentityModule = typeof import('@lib/workspaceVisualIdentity');
const UNCLAIMED_ID = 'unclaimed-user-dashboard';

const loadNewWorkspaceSheet = () =>
  // eslint-disable-next-line no-restricted-syntax -- defer NewWorkspaceSheet popover out of eager NonprofitDashboardV2 shell chunk
  import('./NewWorkspaceSheet').then((m) => ({ default: m.NewWorkspaceSheet }));
const loadWorkspaceContextMenu = () =>
  // eslint-disable-next-line no-restricted-syntax -- defer context menu and rename modal out of eager NonprofitDashboardV2 shell chunk
  import('./V8WorkspaceContextMenu').then((m) => ({ default: m.V8WorkspaceContextMenu }));

const LazyNewWorkspaceSheet = lazy(loadNewWorkspaceSheet);
const LazyV8WorkspaceContextMenu = lazy(loadWorkspaceContextMenu);

function useV8RailLazyWarmup() {
  const [ctxHostMounted, setCtxHostMounted] = useState(false);
  const [identityMod, setIdentityMod] = useState<IdentityModule | null>(null);
  useEffect(() => {
    let live = true;
    // eslint-disable-next-line no-restricted-syntax -- warm visual identity and lazy rail overlays right after mount
    void import('@lib/workspaceVisualIdentity').then((m) => live && setIdentityMod(m));
    void loadWorkspaceContextMenu().then(() => live && setCtxHostMounted(true));
    void loadNewWorkspaceSheet();
    return () => void (live = false);
  }, []);
  return { ctxHostMounted, setCtxHostMounted, identityMod };
}

export function V8SceneRail(
  props: SceneRailProps & {
    orgLocation?: string | null;
    orgId?: string | null;
    nonprofit?: unknown;
    onOpenFiles?: () => void;
  },
) {
  const { activeTab, setActiveTab, allowedTabs, badges, orgLogoUrl, orgName, orgLocation } = props;
  const queryClient = useContext(QueryClientContext) ?? null;
  const { t } = useTranslation('dashboard');
  const evening = useMlScene() === 'evening';
  const rootTab = activeTab.split(':')[0];
  const { tabSignals } = useWorkspacePhilSignals();
  const stakeholder = useStakeholderPrincipal();
  const connectedTools = useConnectedToolsList();
  const [moreToggled, setMoreToggled] = useState(false);
  const [wsSheetOpen, setWsSheetOpen] = useState(false);
  const [ctxTarget, setCtxTarget] = useState<RailContextTarget | null>(null);
  const { ctxHostMounted, setCtxHostMounted, identityMod } = useV8RailLazyWarmup();
  const { collapsed, toggleCollapsed } = useV8RailCollapsed();

  const isStakeholder =
    Boolean(stakeholder.activePrincipal) && isDashboardStakeholderKind(stakeholder.principalKind);
  const badgeFor = (id: string) =>
    (badges?.[id] ?? 0) + (tabSignals?.[id] ?? 0) ||
    (isStakeholder ? 0 : resolveConnectedTabFallbackBadge(id, connectedTools));

  const npObj = props.nonprofit ?? props.account?.nonprofit ?? null;
  const orgMission = readOrgMissionSignal(npObj);
  const orgCategory = strField(npObj, 'category') ?? strField(npObj, 'ntee_code');
  const rawOrgId = props.orgId ?? props.account?.nonprofit?.id ?? null;
  const resolvedOrgId = rawOrgId && rawOrgId !== UNCLAIMED_ID ? rawOrgId : null;

  const scope = useMemo(
    () =>
      resolveWorkspaceScope({
        nonprofitId: isStakeholder ? null : resolvedOrgId,
        activePrincipalId: stakeholder.activePrincipal?.id ?? null,
        targetNonprofitId: stakeholder.targetNonprofitId,
      }),
    [isStakeholder, resolvedOrgId, stakeholder.activePrincipal?.id, stakeholder.targetNonprofitId],
  );

  const railCatalog = useMemo(
    () =>
      resolveV8RailCatalog({
        isStakeholderPrincipal: isStakeholder,
        principalKind: stakeholder.principalKind,
        allowedTabs,
        primaryIds: V8_PRIMARY_IDS,
        navPills: WORKSPACE_NAV_PILLS as unknown as RailRenderablePill[],
      }),
    [allowedTabs, isStakeholder, stakeholder.principalKind],
  );

  const genesisOn = useOrgFeatureFlag('workspace.genesis', resolvedOrgId) || isStakeholder;
  const storeOn = useOrgFeatureFlag('workspace.store', resolvedOrgId) || isStakeholder;
  const orgKey =
    isStakeholder && stakeholder.activePrincipal
      ? `stakeholder:${stakeholder.activePrincipal.id}`
      : (resolvedOrgId ?? props.account?.nonprofit?.id ?? orgName ?? 'default');

  const toolkit = useRailToolkit(
    orgKey,
    { primary: railCatalog.primary, more: railCatalog.more },
    railCatalog.all,
    setActiveTab,
    isStakeholder ? { skipFourRoomsOverride: true } : undefined,
  );
  const synced = useSyncedCustomWorkspaces({
    orgId: isStakeholder ? null : resolvedOrgId,
    workspaceScopeId: scope.workspaceScopeId,
    scopeKind: scope.scopeKind,
    rootTab,
    toolkit,
    onPublishLegacy: publishCustomWorkspace,
    setActiveTab,
  });
  const customList = toolkit.config.customWorkspaces;

  const moreOpen =
    moreToggled ||
    toolkit.more.some(
      (p) =>
        p.id === toolkit.draggingId ||
        (toolkit.selectedCustomId !== null ? p.id === toolkit.selectedCustomId : p.id === rootTab),
    );
  const moreBadge = toolkit.more.reduce((sum, p) => sum + badgeFor(p.id), 0);
  const leadMore = toolkit.more.find((p) => badgeFor(p.id) > 0);
  const moreLabel = t('rail.more', { defaultValue: 'More' });
  const displayOrgName =
    (isStakeholder ? stakeholder.activePrincipal?.displayName : null) ||
    orgName ||
    t('rail.workspace');

  const syncCustomPub = (
    cw: (typeof customList)[number] | null,
    legacy: { id: string; label: string } | null,
  ) => {
    publishCustomWorkspaceMeta(cw ? synced.toMeta(cw) : null);
    publishCustomWorkspace(legacy);
  };

  const { phoneOpen, closeAll, navFooter, phoneChrome } = useV8RailFooter({
    rootTab,
    collapsed,
    displayOrgName,
    onDismissSheet: () => setWsSheetOpen(false),
    onClearCustom: () => (toolkit.setSelectedCustomId(null), syncCustomPub(null, null)),
    onOpenMemory: props.onOpenMemory,
    onOpenFiles: props.onOpenFiles,
    onOpenSettings: props.onOpenSettings,
    stakeholderMode: isStakeholder,
    setActiveTab,
    account: props.account,
  });

  const activatePill = (pillId: string, label: string, isCustom: boolean) => {
    closeAll();
    if (!isCustom && pillId === 'settings' && props.onOpenSettings) {
      toolkit.setSelectedCustomId(null);
      syncCustomPub(null, null);
      props.onOpenSettings();
      return;
    }
    toolkit.setSelectedCustomId(isCustom ? pillId : null);
    if (isCustom) {
      const cw = customList.find((item) => item.id === pillId) ?? null;
      if (cw) publishCustomWorkspaceMeta(synced.toMeta(cw));
      publishCustomWorkspace({ id: pillId, label });
    } else {
      syncCustomPub(null, null);
    }
    setActiveTab(resolveRailPillTargetTab(pillId, customList));
  };

  const previewGhost = useRailWorkspacePreview({
    orgId: isStakeholder ? null : resolvedOrgId,
    customList,
    onOpenCustom: activatePill,
    setActiveTab,
  });

  const handleSwitchHat = async (membership: PrincipalMembership): Promise<boolean> => {
    closeAll();
    const ok = await stakeholder.switchPrincipal(membership.id);
    if (ok) {
      toolkit.setSelectedCustomId(null);
      syncCustomPub(null, null);
      setActiveTab('home');
    }
    return ok;
  };

  const renderPill = (pill: RailRenderablePill, inMore = false) => {
    const isCustom = String(pill.id).startsWith('custom:');
    const label =
      isCustom || isStakeholder ? pill.label : t(`nav.${pill.id}`, { defaultValue: pill.label });
    const targetTab = resolveRailPillTargetTab(pill.id, customList);
    return (
      <V8RailPillButton
        key={pill.id}
        pill={pill}
        inMore={inMore}
        stakeholderMode={isStakeholder}
        evening={evening}
        collapsed={collapsed}
        rootTab={rootTab}
        targetTab={targetTab}
        selectedCustomId={toolkit.selectedCustomId}
        customList={customList}
        identityMod={identityMod}
        orgName={displayOrgName}
        orgMission={orgMission}
        orgCategory={orgCategory}
        badge={isCustom ? 0 : badgeFor(pill.id)}
        label={label}
        drag={toolkit.getPillDragProps(pill.id)}
        consumeDragClick={toolkit.consumeDragClick}
        onWarm={() =>
          !isStakeholder &&
          resolvedOrgId &&
          prefetchV8WorkspacePage(queryClient, resolvedOrgId, targetTab)
        }
        onOpenContext={(target) => (setCtxHostMounted(true), setCtxTarget(target))}
        onActivate={activatePill}
      />
    );
  };

  const handleCreate = (raw: string, appearance?: NewWorkspaceCreateAppearance) => {
    closeAll();
    const ctx = { name: raw, orgName: displayOrgName, orgMission, orgCategory };
    const id = appearance ??
      identityMod?.inferWorkspaceVisualIdentity(ctx) ?? { iconId: 'cases', colorId: 'cases' };
    synced.createWorkspace(raw, { iconId: id.iconId, colorId: id.colorId });
  };
  const onCreateGenesis = useGenesisCreate({ createWorkspace: synced.createWorkspace, closeAll });
  const toggleTitle = collapsed ? 'Expand sidebar' : 'Condense sidebar';

  return (
    <div
      className={v8Styles.v8Dock}
      data-collapsed={collapsed ? 'true' : 'false'}
      data-phone-open={phoneOpen ? 'true' : 'false'}
    >
      <nav
        id={PHONE_NAV_ID}
        className={v8Styles.v8Rail}
        aria-label={t('rail.ariaLabel')}
        data-role="navbar"
        data-testid="workspace-navbar"
      >
        <V8RailHeaderIdentity
          hasMemberships={stakeholder.memberships.length > 1}
          memberships={stakeholder.memberships}
          activeMembership={stakeholder.activeMembership}
          activePrincipal={stakeholder.activePrincipal}
          displayOrgName={displayOrgName}
          resolvedLogoUrl={resolveOrgLogoUrl(npObj, orgLogoUrl, orgName)}
          orgLocation={orgLocation}
          collapsed={collapsed}
          evening={evening}
          toggleTitle={toggleTitle}
          onToggleCollapsed={toggleCollapsed}
          onSwitchHat={handleSwitchHat}
        />
        <div
          className={v8Styles.rnav}
          data-testid="v8-rail-primary-group"
          {...toolkit.primaryDropProps}
        >
          {toolkit.primary.map((pill) => renderPill(pill, false))}
          <GhostRailEntry
            ghost={previewGhost}
            evening={evening}
            collapsed={collapsed}
            identityMod={identityMod}
          />
        </div>
        <div className={v8Styles.nws} {...toolkit.primaryDropProps}>
          <V8RailNewWorkspaceButton
            wsSheetOpen={wsSheetOpen}
            collapsed={collapsed}
            onToggle={() => setWsSheetOpen((o) => !o)}
          />
          {wsSheetOpen ? (
            <Suspense fallback={null}>
              <LazyNewWorkspaceSheet
                onClose={() => setWsSheetOpen(false)}
                onCreate={handleCreate}
                orgName={displayOrgName}
                orgMission={orgMission}
                orgCategory={orgCategory}
                genesis={genesisOn ? { storeEnabled: storeOn, onCreateGenesis } : undefined}
              />
            </Suspense>
          ) : null}
        </div>
        {toolkit.more.length > 0 || toolkit.hasCustomConfig ? (
          <V8RailMoreSection
            moreLabel={moreLabel}
            moreOpen={moreOpen}
            moreBadge={moreBadge}
            leadMoreId={leadMore?.id}
            evening={evening}
            collapsed={collapsed}
            moreDropProps={toolkit.moreDropProps}
            moreGroupDropProps={toolkit.moreGroupDropProps}
            onToggleMore={() => setMoreToggled((o) => !o)}
          >
            {toolkit.more.map((pill) => renderPill(pill, true))}
          </V8RailMoreSection>
        ) : null}
        {navFooter}
        <button
          type="button"
          className={v8Styles.railEdgeToggle}
          onClick={toggleCollapsed}
          aria-label={toggleTitle}
          aria-expanded={!collapsed}
          title={`${toggleTitle} (Cmd+B)`}
          data-testid="scene-rail-edge-toggle"
          tabIndex={-1}
        />
      </nav>
      {ctxHostMounted || ctxTarget ? (
        <Suspense fallback={null}>
          <LazyV8WorkspaceContextMenu
            target={ctxTarget}
            evening={evening}
            customWorkspaces={customList}
            onClose={() => setCtxTarget(null)}
            onOpenPill={activatePill}
            onReorder={toolkit.reorder}
            onMoveGroup={toolkit.moveBetweenGroups}
            onUpdateAppearance={synced.updateAppearance}
            onRenameCustom={synced.renameWorkspace}
            onDeleteCustom={synced.deleteWorkspace}
          />
        </Suspense>
      ) : null}
      {phoneChrome}
    </div>
  );
}
