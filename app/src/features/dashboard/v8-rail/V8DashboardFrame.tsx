import React, {
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { RefreshCw } from 'lucide-react';
import { useInRouterContext, useSearchParams } from 'react-router';
import { QueryClientContext } from '@tanstack/react-query';
import { resolveRoomDisciplineCssVars } from '@api';
import { LazyPhilConnectHost } from '@config/workspaceRegistry';
import SceneChromeOverlays from '../v2/DashboardFrame/components/SceneChrome';
import sceneStyles from '../v2/DashboardFrame/components/sceneChrome.module.css';
import useDashboard from '../v2/DashboardFrame/useDashboard';
import { DashboardChromePrefsProvider } from '@contexts/DashboardChromePrefsContext';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceDataOptional } from '@contexts/WorkspaceDataContext';
import { MemoryPageDoor } from '@features/knowledge-hub';
import { WorkspacePhilSignalsProvider, workspaceAccentVars } from '@features/phil';
import { SkillPalette } from '@features/skills';
import { useMlScene } from '@hooks/useMlScene';
import { useRailOverlayClaim } from '@lib/railOverlayClaim';
import { isDashboardStakeholderKind, resolveWorkspaceScope } from '@lib/stakeholderScope';
import type { CardContextState } from './V8CardContextMenuHost';
import { TestOrgDisciplineBar } from './TestOrgDisciplineBar';
import { V8SceneRail } from './V8SceneRail';
import {
  V8ShellFooterModals,
  V8ShellTopBanners,
  V8StakeholderOverlays,
  bindV8ScrollerCardMenu,
  resolveV8OverlayNonprofit,
} from './V8StakeholderOverlays';
import {
  computeV8SurfaceStyle,
  resolveOrgLocation,
  useV8CustomAccent,
  useV8ShellEffects,
} from './useV8ShellEffects';
import { usePullToRefresh, useTabRefreshRunner } from './useTabRefresh';
import { prefetchV8WorkspacePage } from './v8CardPrefetch';
import { resolveOrgLogoUrl } from './v8RailHelpers';
import v8Styles from './v8Rail.module.css';

const MEMORY_PARAM = 'memory';
const UNCLAIMED_ID = 'unclaimed-user-dashboard';
const loadCardContextMenuOverlay = () =>
  // eslint-disable-next-line no-restricted-syntax -- defer card right-click menu out of eager NonprofitDashboardV2 shell chunk
  import('./V8CardContextMenuHost').then((m) => ({ default: m.V8CardContextMenuOverlay }));
const LazyV8CardContextMenuOverlay = React.lazy(loadCardContextMenuOverlay);

interface V8DashboardFrameProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  nonprofit: unknown;
  donorAttentionCount?: number;
  populatedTabs?: readonly string[] | null;
  onStartEventPlanning?: () => void;
}

interface V8DashboardFrameBodyProps extends V8DashboardFrameProps {
  memoryOpen: boolean;
  setMemoryOpen: (open: boolean) => void;
}

function V8DashboardFrameBody(p: V8DashboardFrameBodyProps) {
  const db = useDashboard();
  const queryClient = useContext(QueryClientContext) ?? null;
  const workspaceData = useWorkspaceDataOptional();
  const stakeholder = useStakeholderPrincipal();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const ws = useWorkspace() as {
    allowedTabs?: string[] | null;
    isDemoMode?: boolean;
    isPro?: boolean;
    isTrialExpired?: boolean;
    isVerified?: boolean;
    nonprofitId?: string;
    philManagePage?: boolean;
  };
  const mlScene = useMlScene();
  const isDemo = Boolean(ws.isDemoMode);
  const nonprofitId = ws.nonprofitId;
  const realNonprofitId = nonprofitId && nonprofitId !== UNCLAIMED_ID ? nonprofitId : null;
  const activePrincipal = stakeholder.activePrincipal;
  const isStakeholderPrincipal =
    Boolean(activePrincipal) && isDashboardStakeholderKind(stakeholder.principalKind);

  const scope = useMemo(
    () =>
      resolveWorkspaceScope({
        nonprofitId: isStakeholderPrincipal ? null : realNonprofitId,
        activePrincipalId: activePrincipal?.id ?? null,
        targetNonprofitId: stakeholder.targetNonprofitId,
      }),
    [activePrincipal?.id, isStakeholderPrincipal, realNonprofitId, stakeholder.targetNonprofitId],
  );

  useV8ShellEffects({
    activeTab: p.activeTab,
    setActiveTab: p.setActiveTab,
    isDemo,
    mlScene,
    philManagePage: ws.philManagePage === true,
  });
  useRailOverlayClaim(db.userMenuOpen);
  const customAccentStyle = useV8CustomAccent(p.activeTab, mlScene);

  const [panel, setPanel] = useState({ files: false, phil: false });
  const [cardMenu, setCardMenu] = useState<CardContextState | null>(null);
  const [cardMenuWarm, setCardMenuWarm] = useState(false);

  const effectiveMemoryOrgId = scope.effectiveNonprofitId ?? realNonprofitId;
  const memorySurfaceActive =
    (isStakeholderPrincipal ? Boolean(effectiveMemoryOrgId) : Boolean(nonprofitId)) && p.memoryOpen;

  const openCardMenu = (cardEl: HTMLElement, x: number, y: number) => {
    setCardMenuWarm(true);
    const title =
      cardEl.querySelector('h2')?.textContent?.trim() ||
      cardEl.getAttribute('aria-label') ||
      'Card';
    setCardMenu({ title, cardEl, x, y });
  };
  const go = (tab: string) => {
    p.setMemoryOpen(false);
    p.setActiveTab(tab);
  };

  useEffect(() => {
    let dead = false;
    void loadCardContextMenuOverlay().then(() => !dead && setCardMenuWarm(true));
    return () => void (dead = true);
  }, []);

  useEffect(() => {
    if (p.memoryOpen && effectiveMemoryOrgId) {
      prefetchV8WorkspacePage(queryClient, effectiveMemoryOrgId, 'memory');
    }
  }, [effectiveMemoryOrgId, p.memoryOpen, queryClient]);

  useEffect(() => {
    const open = () => setPanel((s) => ({ ...s, phil: true }));
    window.addEventListener('ml-open-phil-island', open);
    return () => window.removeEventListener('ml-open-phil-island', open);
  }, []);

  const dockNp =
    p.nonprofit && typeof p.nonprofit === 'object'
      ? (p.nonprofit as { id?: string; name?: string | null; logo_url?: string | null })
      : null;
  const sceneNp = dockNp?.id ? { id: dockNp.id, name: dockNp.name ?? null } : null;
  const overlayNonprofit = resolveV8OverlayNonprofit({
    isStakeholderPrincipal,
    canMountSceneOverlays: scope.canMountSceneOverlays,
    workspaceScopeId: scope.workspaceScopeId,
    activePrincipal,
    sceneNp,
  });

  const verifyEmail = Boolean(
    db.user?.email && !db.user?.email_confirmed_at && !db.user?.confirmed_at,
  );
  const account = db.user
    ? {
        user: db.user,
        nonprofit: dockNp,
        userMenuOpen: db.userMenuOpen,
        setUserMenuOpen: db.setUserMenuOpen,
        userMenuRef: db.userMenuRef,
        navigate: db.navigate,
        handleLogout: db.handleLogout,
      }
    : null;
  const signalsScopeId = scope.workspaceScopeId ?? (nonprofitId || undefined);
  const scrollerMenuHandlers = bindV8ScrollerCardMenu(memorySurfaceActive, openCardMenu);
  const surfaceStyle = computeV8SurfaceStyle(memorySurfaceActive ? 'home' : p.activeTab);
  const { refreshing, runRefresh } = useTabRefreshRunner({
    activeTab: p.activeTab,
    queryClient,
    workspaceRefresh: workspaceData?.refresh,
  });
  const { pullDistance, pullState } = usePullToRefresh({
    scrollerRef,
    disabled: surfaceStyle.overflowY === 'hidden',
    refreshing,
    onRefresh: runRefresh,
  });

  const scrollerRootKey = memorySurfaceActive ? 'memory' : String(p.activeTab).split(':')[0];
  useEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollTop = 0;
  }, [scrollerRootKey]);

  return (
    <WorkspacePhilSignalsProvider nonprofitId={signalsScopeId}>
      <div
        data-dashboard-warm-paper="true"
        data-ml-scene={mlScene}
        data-v8-shell="true"
        data-testid="v8-dashboard-frame"
        className={`${sceneStyles.frameRoot} ${v8Styles.v8FrameRoot}`}
        style={
          {
            ...workspaceAccentVars(p.activeTab, mlScene),
            ...(isStakeholderPrincipal && stakeholder.principalKind
              ? resolveRoomDisciplineCssVars(stakeholder.principalKind, p.activeTab, mlScene)
              : {}),
            ...(customAccentStyle ?? {}),
          } as React.CSSProperties
        }
      >
        <div className={sceneStyles.sky} aria-hidden="true">
          <div className={`${sceneStyles.skyMorning} ${v8Styles.v8SkyMorning}`} />
          <div className={sceneStyles.skyEvening} />
        </div>
        <V8SceneRail
          activeTab={p.activeTab}
          setActiveTab={go}
          allowedTabs={ws.allowedTabs || null}
          populatedTabs={p.populatedTabs}
          badges={{ donors: p.donorAttentionCount }}
          orgId={realNonprofitId}
          nonprofit={p.nonprofit}
          orgLogoUrl={resolveOrgLogoUrl(p.nonprofit)}
          orgName={overlayNonprofit?.name ?? sceneNp?.name ?? null}
          orgLocation={resolveOrgLocation(p.nonprofit)}
          onOpenMemory={() => p.setMemoryOpen(true)}
          onOpenFiles={() => setPanel((s) => ({ ...s, files: true }))}
          onOpenSettings={() => p.setActiveTab('settings')}
          account={account}
        />
        {overlayNonprofit ? (
          <SceneChromeOverlays
            nonprofit={overlayNonprofit}
            user={db.user ?? null}
            activeTab={p.activeTab}
            setActiveTab={p.setActiveTab}
            scene={mlScene}
            memoryOpen={p.memoryOpen && !memorySurfaceActive}
            onMemoryOpenChange={p.setMemoryOpen}
            filesOpen={panel.files}
            onFilesOpenChange={(files) => setPanel((s) => ({ ...s, files }))}
            philOpen={panel.phil}
            onPhilOpenChange={(phil) => setPanel((s) => ({ ...s, phil }))}
          />
        ) : null}
        {scope.canMountSceneOverlays || isStakeholderPrincipal ? (
          <V8StakeholderOverlays
            workspaceScopeId={scope.workspaceScopeId}
            principalName={activePrincipal?.displayName ?? overlayNonprofit?.name ?? null}
            principalKind={stakeholder.principalKind}
            isStakeholderPrincipal={isStakeholderPrincipal}
            activeTab={p.activeTab}
            philOpen={panel.phil}
            onOpenPhil={() => setPanel((s) => ({ ...s, phil: true }))}
            memorySurfaceActive={memorySurfaceActive}
          />
        ) : null}
        <main className={`${sceneStyles.main} ${v8Styles.v8Main}`}>
          <TestOrgDisciplineBar
            activeTab={p.activeTab}
            nonprofitId={realNonprofitId}
            onOpenPhil={() => setPanel((s) => ({ ...s, phil: true }))}
          />
          <V8ShellTopBanners
            showVerifyEmail={!isDemo && verifyEmail}
            userEmail={db.user?.email}
            showSandboxBanner={Boolean(!db.user && !p.nonprofit && !isStakeholderPrincipal)}
            isSandboxHovered={db.isSandboxHovered}
            onClaimClick={() => db.navigate('/create-account')}
            setIsSandboxHovered={db.setIsSandboxHovered}
          />
          <div data-scene-native="true" className={v8Styles.v8Col}>
            <div
              ref={scrollerRef}
              data-testid="v8-content-surface-scroller"
              className={v8Styles.v8Scroller}
              style={surfaceStyle}
              {...scrollerMenuHandlers}
            >
              {pullState !== 'idle' ? (
                <div
                  className={v8Styles.v8PullRefresh}
                  role="status"
                  aria-live="polite"
                  data-testid="tab-pull-refresh-indicator"
                  data-pull-state={pullState}
                  style={{ height: pullDistance, opacity: Math.min(1, pullDistance / 36) }}
                >
                  <RefreshCw
                    size={14}
                    aria-hidden="true"
                    className={
                      pullState === 'refreshing' ? v8Styles.v8PullRefreshSpinner : undefined
                    }
                    style={
                      pullState !== 'refreshing'
                        ? { transform: `rotate(${Math.min(180, pullDistance * 3)}deg)` }
                        : undefined
                    }
                  />
                  <span>
                    {pullState === 'refreshing'
                      ? 'Refreshing tab...'
                      : pullState === 'armed'
                        ? 'Release to refresh'
                        : 'Pull to refresh'}
                  </span>
                </div>
              ) : null}
              {memorySurfaceActive ? (
                effectiveMemoryOrgId ? (
                  <MemoryPageDoor
                    nonprofitId={effectiveMemoryOrgId}
                    setActiveTab={go}
                    onAddFile={() => setPanel((s) => ({ ...s, files: true }))}
                  />
                ) : (
                  <div role="status" aria-label="Loading Memory">
                    <span className="sr-only">Loading Memory</span>
                  </div>
                )
              ) : (
                p.children
              )}
              {cardMenuWarm || cardMenu ? (
                <Suspense fallback={null}>
                  <LazyV8CardContextMenuOverlay menu={cardMenu} onClose={() => setCardMenu(null)} />
                </Suspense>
              ) : null}
            </div>
          </div>
        </main>
        <V8ShellFooterModals
          showUpgradeBanner={Boolean(
            !isDemo && ws.isPro && !ws.isVerified && !isStakeholderPrincipal,
          )}
          nonprofitId={nonprofitId}
          isTrialExpired={Boolean(ws.isTrialExpired)}
          confirmLogoutOpen={Boolean(db.confirmLogoutModalOpen)}
          onCloseLogout={() => db.setConfirmLogoutModalOpen(false)}
          onConfirmLogout={db.proceedWithLogout}
          unsavedItems={db.unsavedItems}
        />
        <SkillPalette
          nonprofitId={scope.workspaceScopeId ?? (nonprofitId || null)}
          userId={db.user?.id ?? null}
        />
        <Suspense fallback={null}>
          <LazyPhilConnectHost nonprofitId={scope.workspaceScopeId ?? (nonprofitId || null)} />
        </Suspense>
      </div>
    </WorkspacePhilSignalsProvider>
  );
}

function V8DashboardFrameRouted(props: V8DashboardFrameProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const memoryOpen = searchParams.get(MEMORY_PARAM) === '1';
  const setMemoryOpen = useCallback(
    (nextOpen: boolean) => {
      setSearchParams(
        (prev) => {
          const current = prev.get(MEMORY_PARAM) === '1';
          if (nextOpen === current) return prev;
          const next = new URLSearchParams(prev);
          if (nextOpen) next.set(MEMORY_PARAM, '1');
          else next.delete(MEMORY_PARAM);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );
  return <V8DashboardFrameBody {...props} memoryOpen={memoryOpen} setMemoryOpen={setMemoryOpen} />;
}

function V8DashboardFrameUnrouted(props: V8DashboardFrameProps) {
  const [memoryOpen, setMemoryOpen] = useState(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get(MEMORY_PARAM) === '1',
  );
  return <V8DashboardFrameBody {...props} memoryOpen={memoryOpen} setMemoryOpen={setMemoryOpen} />;
}

export function V8DashboardFrame(props: V8DashboardFrameProps) {
  const inRouter = useInRouterContext();
  return (
    <DashboardChromePrefsProvider inV8Shell>
      {inRouter ? <V8DashboardFrameRouted {...props} /> : <V8DashboardFrameUnrouted {...props} />}
    </DashboardChromePrefsProvider>
  );
}
