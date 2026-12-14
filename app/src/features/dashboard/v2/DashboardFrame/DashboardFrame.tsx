import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { LazyPhilConnectHost } from '@config/workspaceRegistry';
import useDashboard from './useDashboard';
import SandboxBanner from './components/SandboxBanner';
import EmailVerificationBanner from './components/EmailVerificationBanner';
import ConfirmLogoutModal from './components/ConfirmLogoutModal';
import DashboardContentSurface from './components/DashboardContentSurface';
import SceneChromeOverlays from './components/SceneChrome';
import SceneRail from './components/SceneRail';
import sceneStyles from './components/sceneChrome.module.css';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { DashboardChromePrefsProvider } from '@contexts/DashboardChromePrefsContext';
import { useMlScene } from '@hooks/useMlScene';
import { useThemeOptional } from '@contexts/ThemeContext';
import UpgradeToVerifiedBanner from './components/UpgradeToVerifiedBanner';
import { trackEvent } from '@lib/monitoring';
import TrialBanner from '../TrialBanner';
import TrialExpiredModal from '../TrialExpiredModal';
import {
  getPhilUiActionTargetTab,
  PHIL_UI_ACTION_EVENT,
  workspaceAccentVars,
  WorkspacePhilSignalsProvider,
} from '@features/phil';
import { SkillPalette } from '@features/skills';
import { clearFinancialsPhilSubTab } from '@lib/financialsPhilContextBridge';
import { installDevLayerViewportGuard } from '@lib/devLayerViewportGuard';

function DashboardFrameInner({
  children,
  activeTab,
  setActiveTab,
  nonprofit,
  donorAttentionCount,
  populatedTabs,
  onStartEventPlanning: _onStartEventPlanning,
}: {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  nonprofit: unknown;
  /** Live donor stewardship-queue size, rendered as the Donors rail badge. */
  donorAttentionCount?: number;
  /** Tabs with touched records; unpopulated primary tabs collapse into More. */
  populatedTabs?: readonly string[] | null;
  /** Wired from dashboard shell; reserved for Phil / events handoff */
  onStartEventPlanning?: () => void;
}) {
  const db = useDashboard();
  const {
    allowedTabs,
    isDemoMode: isDemo,
    isPro,
    isTrialExpired,
    isVerified,
    nonprofitId,
  } = useWorkspace() as any;

  const emailVerificationRequired = Boolean(
    db.user?.email && !db.user?.email_confirmed_at && !db.user?.confirmed_at,
  );
  const PHIL_HANDOFF_KEY = 'mindlight_phil_handoff';

  const openPhilTabWithHandoff = useCallback((detail: Record<string, unknown>) => {
    try {
      const hasPrompt = typeof detail.prompt === 'string' && detail.prompt.trim().length > 0;
      sessionStorage.setItem(
        PHIL_HANDOFF_KEY,
        JSON.stringify({
          openLatest: !hasPrompt,
          modeKey: typeof detail.modeKey === 'string' ? detail.modeKey : null,
          prompt: hasPrompt ? detail.prompt : null,
          sourceContext:
            detail.sourceContext && typeof detail.sourceContext === 'object'
              ? detail.sourceContext
              : null,
          submitImmediately: detail.submitImmediately === true,
        }),
      );
    } catch {
      /* ignore */
    }
    window.dispatchEvent(new CustomEvent('ml-open-phil-island'));
  }, []);

  useEffect(() => {
    const handleOpenPhil = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, unknown>>).detail || {};
      openPhilTabWithHandoff(detail);
    };
    window.addEventListener('open-phil', handleOpenPhil);
    return () => window.removeEventListener('open-phil', handleOpenPhil);
  }, [openPhilTabWithHandoff]);

  useEffect(() => {
    installDevLayerViewportGuard();
  }, []);

  useEffect(() => {
    const handlePhilUiAction = (event: Event) => {
      const detail = (event as CustomEvent<{ action?: any }>).detail;
      if (!detail?.action) return;
      setActiveTab(getPhilUiActionTargetTab(detail.action));
    };
    window.addEventListener(PHIL_UI_ACTION_EVENT, handlePhilUiAction);
    return () => window.removeEventListener(PHIL_UI_ACTION_EVENT, handlePhilUiAction);
  }, [setActiveTab]);

  useEffect(() => {
    trackEvent('dashboard_activated', { is_demo: isDemo });
  }, [isDemo]);

  useEffect(() => {
    if (activeTab === 'discovery-map' || activeTab.startsWith('discovery-map:')) {
      setActiveTab('home');
      return;
    }
    if (activeTab !== 'financials' && activeTab !== 'phil') {
      clearFinancialsPhilSubTab();
    }
  }, [activeTab, setActiveTab]);

  // Mirrored Phil chat dock: work windows host the SAME live conversation as
  // the Phil tab and the Home split (state hoisted in `PhilStateProvider`),
  // tinted with the window's nav accent. Home and the program workspace embed
  // their own copy, so the allowlist (owned by @features/phil) excludes them.
  const dockNonprofit = nonprofit as {
    id?: string;
    name?: string | null;
    logo_url?: string | null;
  } | null;

  // Scene layer: the clock warms every workspace window toward gold in the
  // evening (token overrides in theme-contract.css key off this attribute).
  const mlScene = useMlScene();
  const setThemeMode = useThemeOptional()?.setThemeMode;

  // Scene chrome overlay state, hoisted so the rail can drive the overlays.
  const [sceneMemoryOpen, setSceneMemoryOpen] = useState(false);
  const [sceneFilesOpen, setSceneFilesOpen] = useState(false);
  const [scenePhilOpen, setScenePhilOpen] = useState(false);
  /**
   * Which pane the Phil sheet opens on. The rail's Chats button asks for the
   * conversation list; every other opener (the capsule, Team's handoff event)
   * leaves it on the live thread.
   */
  const [scenePhilOpenTo, setScenePhilOpenTo] = useState<'chat' | 'history'>('chat');
  const sceneNonprofit = dockNonprofit?.id
    ? { id: dockNonprofit.id, name: dockNonprofit.name ?? null }
    : null;
  const orgLogoUrl = dockNonprofit?.logo_url ?? null;

  // Any body (Team's thread handoff, Home's next action, voice submit) raises
  // the island by asking the shell. The island is the shell's on every tab
  // since the 2026-10-27 reshape; Home no longer hosts its own.
  useEffect(() => {
    const openIsland = () => {
      setScenePhilOpenTo('chat');
      setScenePhilOpen(true);
    };
    window.addEventListener('ml-open-phil-island', openIsland);
    return () => window.removeEventListener('ml-open-phil-island', openIsland);
  }, []);

  /**
   * Mirror the scene onto documentElement.
   *
   * The scene attribute lives on the frame div below and `data-scene-native` on
   * the content surface inside it, so anything portaled into `document.body`
   * escaped both and could not be themed at all: every `var(--ml-color-*, <light
   * literal>)` in a portaled modal or toast resolved to the literal. Putting the
   * scene on the document root gives those subtrees a themed ancestor, which
   * theme-contract.css picks up through its `:root[data-ml-scene=...]` arm.
   *
   * It ALSO aligns `data-theme`, and that half is what actually fixes the
   * user-visible bug. There are two independent switches in this app:
   * `data-theme` (light/dark, owned by ThemeContext) and `data-ml-scene`
   * (morning/evening, owned by the clock and the scene toggle). Nothing in the UI
   * calls ThemeContext's toggle, so `data-theme` sits frozen at `light` forever,
   * while the only switch a user can press changes the scene. And
   * `:root[data-theme='light'][data-skin='default']` is specificity 0,3,0 against
   * the scene arm's 0,2,0, so it WINS for every token it defines. Net effect:
   * pressing the scene toggle flipped the tiles inside the dashboard content but
   * left text and page background stuck light, which is the "some tiles stay a
   * specific colour" report.
   *
   * Both attributes are restored on unmount, so the evening palette never
   * outlives the dashboard. Marketing and Phil surfaces stay deliberately light
   * regardless of the clock, which is the documented intent in ThemeContext.
   */
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute('data-ml-scene');
    root.setAttribute('data-ml-scene', mlScene);
    // data-theme goes through ThemeContext, never straight onto the element.
    // ThemeProvider owns that attribute, and React runs child effects BEFORE
    // parent ones, so writing it here would be overwritten by the provider on a
    // direct /dashboard load and only look right after a later scene change.
    setThemeMode?.(mlScene === 'evening' ? 'dark' : 'light');
    return () => {
      // Back to light on the way out, so marketing and Phil surfaces stay light
      // regardless of the clock, as ThemeContext documents.
      setThemeMode?.('light');
      if (previous === null) root.removeAttribute('data-ml-scene');
      else root.setAttribute('data-ml-scene', previous);
    };
  }, [mlScene, setThemeMode]);

  return (
    <WorkspacePhilSignalsProvider nonprofitId={nonprofitId}>
      <div
        data-dashboard-warm-paper="true"
        data-ml-scene={mlScene}
        className={sceneStyles.frameRoot}
        style={
          {
            display: 'flex',
            width: '100vw',
            height: '100vh',
            overflow: 'hidden',
            position: 'relative',
            background: 'var(--ml-color-bg-app, #faf7f0)',
            color: 'var(--ml-color-text-primary, #111827)',
            fontFamily: '"Manrope", sans-serif',
            /**
             * The active tab's accent, published for the whole scene, as a fill
             * variable and a text variable.
             *
             * The UI standard is one accent per workspace, but until now that
             * lived only in JS (`DASHBOARD_TAB_ACCENTS`) and every consumer had
             * to import the map and thread a hex down. Shared chrome that has no
             * idea which tab it is rendering inside — `CustomSelect` above all —
             * therefore fell back to brand gold everywhere, which is wrong on
             * every tab but Home/Trail/Phil. As CSS variables they are ambient:
             * anything under the frame can tint to its workspace with no prop
             * threading and no import.
             *
             * Scoped to the frame on purpose. Marketing and public pages are
             * outside it, so their controls keep the brand-gold fallback.
             *
             * See `workspaceAccentVars.ts` in the phil shell for why the ink one exists and why the
             * 70% is measured rather than picked.
             */
            ...workspaceAccentVars(activeTab, mlScene),
          } as React.CSSProperties
        }
      >
        {/* Ambient sky behind everything; scene crossfade via data-ml-scene. */}
        <div className={sceneStyles.sky} aria-hidden="true">
          <div className={sceneStyles.skyMorning} />
          <div className={sceneStyles.skyEvening} />
        </div>

        <SceneRail
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          allowedTabs={allowedTabs || null}
          populatedTabs={populatedTabs}
          badges={{ donors: donorAttentionCount }}
          orgLogoUrl={orgLogoUrl}
          orgName={sceneNonprofit?.name ?? null}
          onOpenMemory={() => setSceneMemoryOpen(true)}
          // The shell's setter routes `settings` to the pop-up (useSettingsDialogRoute).
          onOpenSettings={() => setActiveTab('settings')}
          account={
            db.user
              ? {
                  user: db.user,
                  nonprofit: dockNonprofit,
                  userMenuOpen: db.userMenuOpen,
                  setUserMenuOpen: db.setUserMenuOpen,
                  userMenuRef: db.userMenuRef,
                  navigate: db.navigate,
                  handleLogout: db.handleLogout,
                }
              : null
          }
        />

        {sceneNonprofit ? (
          <SceneChromeOverlays
            nonprofit={sceneNonprofit}
            user={db.user ?? null}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            scene={mlScene}
            memoryOpen={sceneMemoryOpen}
            onMemoryOpenChange={setSceneMemoryOpen}
            filesOpen={sceneFilesOpen}
            onFilesOpenChange={setSceneFilesOpen}
            philOpen={scenePhilOpen}
            onPhilOpenChange={setScenePhilOpen}
            philOpenTo={scenePhilOpenTo}
          />
        ) : null}

        <main
          className={sceneStyles.main}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            position: 'relative',
            zIndex: 1,
            overflow: 'hidden',
            background: 'transparent',
          }}
        >
          {!isDemo && emailVerificationRequired && (
            <EmailVerificationBanner email={db.user?.email} />
          )}
          <TrialBanner />
          {!db.user && !nonprofit && (
            <SandboxBanner
              isSandboxHovered={db.isSandboxHovered}
              onClaimClick={() => db.navigate('/create-account')}
              setIsSandboxHovered={db.setIsSandboxHovered}
            />
          )}

          {/* Scene shell: one content column on the ambient sky. The mirrored
              right-hand chat dock is retired; Phil lives in the bottom island
              on every window (same live thread, hoisted state). */}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <DashboardContentSurface activeTab={activeTab} nonprofitId={nonprofitId}>
              {children}
            </DashboardContentSurface>
          </div>
        </main>

        {!isDemo && isPro && !isVerified && <UpgradeToVerifiedBanner nonprofitId={nonprofitId} />}

        <TrialExpiredModal isOpen={isTrialExpired} onClose={() => {}} />

        {/* Global slash-skill command palette (opens on / and cmd+k). */}
        <SkillPalette nonprofitId={nonprofitId || null} userId={db.user?.id ?? null} />

        {/* Phil's connect flows, mounted once for the whole workspace. The only
            listener for PHIL_LAUNCH_INTEGRATION_EVENT used to live inside the
            finance Connections tab, so Phil's "Connect QuickBooks" button was a
            silent no-op from every other screen. Renders nothing until a flow
            needs a modal. */}
        <Suspense fallback={null}>
          <LazyPhilConnectHost nonprofitId={nonprofitId || null} />
        </Suspense>

        <ConfirmLogoutModal
          isOpen={db.confirmLogoutModalOpen}
          onClose={() => db.setConfirmLogoutModalOpen(false)}
          onConfirm={db.proceedWithLogout}
          unsavedItems={db.unsavedItems}
        />
      </div>
    </WorkspacePhilSignalsProvider>
  );
}

const DashboardFrame = ({
  children,
  activeTab,
  setActiveTab,
  nonprofit,
  donorAttentionCount,
  populatedTabs,
  onStartEventPlanning,
}: {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  nonprofit: unknown;
  /** Live donor stewardship-queue size, rendered as the Donors rail badge. */
  donorAttentionCount?: number;
  populatedTabs?: readonly string[] | null;
  onStartEventPlanning?: () => void;
}) => (
  <DashboardChromePrefsProvider>
    <DashboardFrameInner
      activeTab={activeTab}
      setActiveTab={setActiveTab}
      nonprofit={nonprofit}
      donorAttentionCount={donorAttentionCount}
      populatedTabs={populatedTabs}
      onStartEventPlanning={onStartEventPlanning}
    >
      {children}
    </DashboardFrameInner>
  </DashboardChromePrefsProvider>
);

export default DashboardFrame;
