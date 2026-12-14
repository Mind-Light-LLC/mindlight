import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { resolveRoomDisciplineCssVars, type WorkspaceStakeholderKind } from '@api';
import { ToastProvider } from '@components/ui/Toast';
import { DashboardChromePrefsProvider } from '@contexts/DashboardChromePrefsContext';
import { PhilAssistantProvider } from '@contexts/PhilAssistantContext';
import { PhilConversationsProvider } from '@contexts/PhilConversationsContext';
import { StakeholderPrincipalOverrideProvider } from '@contexts/StakeholderPrincipalContext';
import { UnsavedChangesProvider } from '@contexts/UnsavedChangesContext';
import { WorkspaceProvider } from '@contexts/WorkspaceContext';
import { WorkspaceDataProvider } from '@contexts/WorkspaceDataContext';
import {
  PhilPillBar,
  PhilStateProvider,
  WorkspacePhilSignalsProvider,
  pillBarPlaceholder,
  workspaceAccentVars,
} from '@features/phil';
import { StakeholderWorkspaceSurface } from '@features/widgets';
import {
  STAKEHOLDER_PREVIEW_META,
  buildStakeholderPreviewPrincipalContext,
  parseStakeholderPreviewKind,
  toStakeholderPreviewRailTabKey,
} from './stakeholderWorkspacesPreviewFixtures';

// Defer @features/dashboard so importing the @features/design-previews barrel in jsdom tests
// (e.g. StencilGalleryPage) does not eagerly load NonprofitDashboardV2 / sceneChrome.module.css.
const LazyV8SceneRail = lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- defer @features/dashboard barrel until preview mounts
  import('@features/dashboard').then((m) => ({ default: m.V8SceneRail })),
);

const noop = () => undefined;
const noopAsync = async () => undefined;

const INERT_VOICE = {
  available: false,
  isArmed: false,
  toggle: noop,
} as const;

declare global {
  interface Window {
    __mlSetStakeholderPreview?: (next: { kind: WorkspaceStakeholderKind; room: string }) => void;
  }
}

/**
 * Dev-only route `/__previews/stakeholder-workspaces?kind=...&room=...&open=...`
 * mounting the production V8 shell (`V8SceneRail` + `StakeholderWorkspaceSurface`
 * + bottom `PhilPillBar`) with zero preview-only chrome and zero database writes.
 */
export default function StakeholderWorkspacesPreviewPage() {
  const params = new URLSearchParams(window.location.search);
  const initialKind = parseStakeholderPreviewKind(params.get('kind'));
  const [kind, setKind] = useState<WorkspaceStakeholderKind>(initialKind);
  const meta = STAKEHOLDER_PREVIEW_META[kind];
  const [room, setRoom] = useState<string>(params.get('room') || meta.defaultRoom);
  const openParam = params.get('open')?.trim() || null;

  const railTab = toStakeholderPreviewRailTabKey(kind, room);

  const setActiveTab = useCallback((nextTab: string) => {
    setRoom(nextTab);
  }, []);

  useEffect(() => {
    window.__mlSetStakeholderPreview = (next) => {
      setKind(next.kind);
      setRoom(next.room);
    };
    return () => {
      delete window.__mlSetStakeholderPreview;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const prev = root.getAttribute('data-ml-scene');
    root.setAttribute('data-ml-scene', 'morning');
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
    const syncScale = () => {
      const w = window.innerWidth || 1440;
      const h = window.innerHeight || 900;
      const rawRatio = Math.min(w / 1440, (h / 900) * 1.04);
      const scale = Number(clamp(1 + (rawRatio - 1) * 0.42, 0.88, 1.24).toFixed(3));
      const railScale = Number(
        (w <= 1440 ? scale : clamp(1 + ((w - 1440) / 1120) * 0.35, 1, 1.35)).toFixed(3),
      );
      const mobile = w < 768;
      const wideBonus = w > 1440 ? Math.round(((w - 1440) / 1120) * 28) : 0;
      const railW = mobile ? 0 : Math.round(clamp(200 * railScale + wideBonus, 188, 298));
      const gap = Math.round(clamp(14 * scale, 11, 20));
      const rowH =
        !mobile && h >= 660
          ? Math.round(
              clamp(
                Math.floor((h - Math.round(132 * scale) - Math.round(94 * scale) - 3 * gap) / 4),
                136,
                266,
              ),
            )
          : 164;
      root.style.setProperty('--ws-scale', String(scale));
      root.style.setProperty('--ws-rail-scale', String(railScale));
      root.style.setProperty('--ws-rail-w', `${railW}px`);
      root.style.setProperty('--ws-active-rail-w', `${railW}px`);
      root.style.setProperty('--ws-row-h', `${rowH}px`);
      root.style.setProperty('--ws-gap', `${gap}px`);
      root.style.setProperty('--ws-foot-pad', `${Math.round(clamp(108 * scale, 96, 144))}px`);
      root.style.setProperty('--ws-phil-h', `${Math.round(clamp(60 * scale, 52, 74))}px`);
      root.style.setProperty('--ws-phil-btn', `${Math.round(clamp(42 * scale, 36, 52))}px`);
      root.style.setProperty('--ws-phil-bottom', `${Math.round(clamp(20 * scale, 14, 28))}px`);
    };
    syncScale();
    window.addEventListener('resize', syncScale);
    return () => {
      window.removeEventListener('resize', syncScale);
      if (prev === null) root.removeAttribute('data-ml-scene');
      else root.setAttribute('data-ml-scene', prev);
    };
  }, []);

  useEffect(() => {
    if (!openParam) return undefined;
    const timer = window.setTimeout(() => {
      const target =
        document.querySelector<HTMLElement>(
          `[data-testid="stakeholder-card-${openParam}"] button[aria-label^="Open "]`,
        ) ??
        document.querySelector<HTMLElement>(
          '[data-testid="stakeholder-card-grid"] button[aria-label^="Open "]',
        );
      target?.click();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [kind, openParam, room]);

  const principalCtx = useMemo(
    () => buildStakeholderPreviewPrincipalContext(kind, meta.orgName),
    [kind, meta.orgName],
  );

  const providerNonprofit = useMemo(
    () =>
      kind === 'nonprofit'
        ? {
            id: 'np-san-lorenzo-1',
            name: meta.orgName,
            logo_url: null,
            location: { city: 'San Lorenzo', state: 'CA' },
            focus_areas: ['Community Food', 'Family Support'],
            plan_type: 'pro',
            is_verified: true,
          }
        : null,
    [kind, meta.orgName],
  );

  const previewUser = useMemo(
    () => ({
      id: 'u-preview-1',
      email: 'team@mindlight.studio',
      user_metadata: { full_name: meta.roleLabel.split(' · ')[0] || 'Alex Rivera' },
    }),
    [meta.roleLabel],
  );

  const shellStyle = useMemo(
    () =>
      ({
        display: 'flex',
        width: '100vw',
        height: '100vh',
        overflow: 'hidden',
        background: 'var(--ml-color-bg-app)',
        color: 'var(--ml-color-text-primary)',
        ...workspaceAccentVars(railTab, 'morning'),
        ...(kind !== 'nonprofit' ? resolveRoomDisciplineCssVars(kind, railTab, 'morning') : {}),
      }) as React.CSSProperties,
    [kind, railTab],
  );

  return (
    <ToastProvider>
      <UnsavedChangesProvider>
        <div
          data-dashboard-warm-paper="true"
          data-ml-scene="morning"
          data-v8-shell="true"
          data-testid="stakeholder-workspaces-preview"
          data-stakeholder-kind={kind}
          style={shellStyle}
        >
          <MotionConfig reducedMotion="user">
            <StakeholderPrincipalOverrideProvider value={principalCtx}>
              <PhilAssistantProvider>
                <WorkspaceProvider
                  nonprofit={providerNonprofit}
                  team={[]}
                  volunteerConfig={null}
                  refreshWorkspace={noopAsync}
                  notify={null}
                  activeDashboardTab={railTab}
                  setActiveDashboardTab={setActiveTab}
                >
                  <PhilConversationsProvider>
                    <PhilStateProvider>
                      <WorkspaceDataProvider
                        nonprofit={providerNonprofit}
                        user={previewUser}
                        team={[]}
                        events={[]}
                        donations={[]}
                        volunteers={[]}
                        invitations={[]}
                        rsvps={[]}
                        tickets={[]}
                        refresh={noopAsync}
                        profile={{ id: 'u-preview-1', full_name: 'Christina Alvarez' }}
                      >
                        <DashboardChromePrefsProvider inV8Shell>
                          <WorkspacePhilSignalsProvider
                            nonprofitId={principalCtx.workspaceScopeId ?? 'np-san-lorenzo-1'}
                          >
                            <Suspense fallback={null}>
                              <LazyV8SceneRail
                                activeTab={railTab}
                                setActiveTab={setActiveTab}
                                allowedTabs={null}
                                orgId={providerNonprofit?.id ?? null}
                                nonprofit={providerNonprofit}
                                orgLogoUrl={null}
                                orgName={meta.orgName}
                                orgLocation="San Lorenzo, CA"
                                onOpenMemory={noop}
                                onOpenSettings={() => setActiveTab('settings')}
                                account={null}
                              />
                            </Suspense>
                            <main
                              data-scene-native="true"
                              style={{
                                flex: 1,
                                minWidth: 0,
                                overflowY: 'auto',
                                overflowX: 'hidden',
                                paddingBottom: '5.5rem',
                              }}
                            >
                              <StakeholderWorkspaceSurface
                                principalKind={kind}
                                principalId={`prin-live-${kind}`}
                                workspaceScopeId={`mind-light-test-nonprofit:preview:${kind}`}
                                orgName={meta.orgName}
                                activeTab={room}
                                setActiveTab={setActiveTab}
                                testOrgPreviewSampleMode
                              />
                            </main>
                            <PhilPillBar
                              hidden={false}
                              chip={null}
                              reaction={null}
                              placeholder={pillBarPlaceholder(railTab)}
                              voice={INERT_VOICE}
                              onOpen={noop}
                              onSend={noop}
                              onOrbReact={noop}
                            />
                          </WorkspacePhilSignalsProvider>
                        </DashboardChromePrefsProvider>
                      </WorkspaceDataProvider>
                    </PhilStateProvider>
                  </PhilConversationsProvider>
                </WorkspaceProvider>
              </PhilAssistantProvider>
            </StakeholderPrincipalOverrideProvider>
          </MotionConfig>
        </div>
      </UnsavedChangesProvider>
    </ToastProvider>
  );
}
