import React, { Suspense, useEffect, useRef } from 'react';
import { NAV_ITEMS } from './DashboardFrame/constants';
import { resolveWorkspaceId } from '@config/workspaceDescriptors';
import { getWorkspaceDescriptor } from '@config/workspaceRegistry';
import type { WorkspaceStakeholderKind } from '@api';
import ViewErrorBoundary from '@components/ui/ViewErrorBoundary';
import LockedView from './views/LockedView';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { useTestOrgDisciplinePreview } from '@contexts/TestOrgDisciplinePreviewContext';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { WorkspaceTabTransition } from '@components/ui/workspace';
import { isDashboardTabAllowed } from '@lib/workspaceDashboardAllowlist';
import { isTestAccountEmail } from '@lib/auth/isTestAccount';

const LazyStakeholderWorkspaceSurface = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy load stakeholder grid surface like registry workspace bodies
  import('@features/widgets').then((m) => ({ default: m.StakeholderWorkspaceSurface })),
);
const LazyCanonicalMockupStudioSurface = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- lazy load test-org canonical mockup studio on production components
  import('@features/widgets').then((m) => ({ default: m.CanonicalMockupStudioSurface })),
);

/**
 * Fires once when `onReady` becomes available. The effect depends only on presence (`enabled`), not on
 * callback identity, so fast re-renders (common in Chrome) do not cancel an in-flight rAF and skip firing.
 */
const InitialReadySignal = ({ onReady }: { onReady?: (() => void) | null }) => {
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const enabled = Boolean(onReady);

  useEffect(() => {
    if (!enabled) return undefined;

    let cancelled = false;
    const frameId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      onReadyRef.current?.();
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frameId);
    };
  }, [enabled]);

  return null;
};

const getLandingTabKey = (tab) => (tab ? tab.split(':')[0] : '');

/**
 * Whether the viewer may open this tab, separated from rendering it.
 *
 * Returns the LockedView to show INSTEAD of the workspace, or null to proceed.
 * Two independent gates, in this order: the per-member tab allowlist, then the
 * tab's required capability (which org leadership, platform admins and test
 * accounts bypass). Kept at module scope so access control reads as its own
 * decision rather than the opening third of the render path.
 */
const resolveAccessDenial = ({
  tabId,
  allowedTabs,
  profile,
  user,
  team,
  nonprofitId,
  setActiveTab,
}) => {
  if (allowedTabs && !isDashboardTabAllowed(tabId, allowedTabs)) {
    return (
      <ViewErrorBoundary viewName="Access Denied">
        <LockedView
          tabId={tabId.split(':')[0]}
          nonprofitId={nonprofitId}
          onGoBack={() => setActiveTab('phil')}
        />
      </ViewErrorBoundary>
    );
  }

  const activeNavItem = NAV_ITEMS.find(
    (item) => tabId === item.id || tabId.startsWith(item.id + ':'),
  );
  const requiredCap = (activeNavItem as { requiredCapability?: string } | undefined)
    ?.requiredCapability;
  if (!requiredCap) return null;

  const teamRole = team.find((m) => m.profile_id === user?.id)?.role;
  const isOwnerTab =
    teamRole === 'founder' || teamRole === 'executive_director' || teamRole === 'admin';
  const hasCapability = (profile?.capabilities || []).includes(requiredCap);
  const isAdmin = profile?.user_type === 'platform_admin';
  const isTestUser = isTestAccountEmail(user?.email);
  if (hasCapability || isOwnerTab || isAdmin || isTestUser) return null;

  return (
    <ViewErrorBoundary viewName="Access Denied">
      <LockedView
        tabId={activeNavItem.id}
        nonprofitId={nonprofitId}
        onGoBack={() => setActiveTab('home')}
      />
    </ViewErrorBoundary>
  );
};

export const DashboardViewManager = ({
  activeTab,
  setActiveTab,
  nonprofit,
  user,
  profile,
  team,
  // `events` and `volunteers` are no longer threaded here: every body reads the
  // workspace payload from context. `donations` stays only because the Events
  // body forwards it to the EventManager module, which is shell wiring.
  donations,
  // invitations / rsvps / tickets are no longer threaded through here: the
  // bodies that used them (Team, Events) read the workspace payload from
  // WorkspaceDataContext. This list shrinks with each Phase 1 conversion, and
  // shrinking it is the point.
  dataLoading: _dataLoading = false,
  onRefresh,
  setSelectedEventId,
  selectedEventId,
  setActiveServiceModal: _setActiveServiceModal,
  handleEventPhotoUpload,
  navigate,
  initialLandingTab,
  onInitialReady = undefined,
}) => {
  const workspaceCtx = useWorkspace() as {
    allowedTabs: string[] | null;
    principalKind?: WorkspaceStakeholderKind | null;
    workspaceScopeId?: string | null;
    targetNonprofitId?: string | null;
    activePrincipal?: { id?: string; displayName?: string } | null;
  };
  const { allowedTabs } = workspaceCtx;
  const principalCtx = useStakeholderPrincipal();
  const testOrgPreview = useTestOrgDisciplinePreview();
  const effectivePrincipalKind = workspaceCtx.principalKind ?? principalCtx.principalKind ?? null;
  const shouldSignalInitialReady =
    Boolean(onInitialReady) && getLandingTabKey(initialLandingTab) === getLandingTabKey(activeTab);
  // `isOwner` and `canManageOrganizationSettings` both moved to
  // WorkspaceDataContext, which derives them once from the same team + user +
  // profile rather than here, for each body that wanted them.

  const renderTab = (tabId: string) => {
    const tabRoot = getLandingTabKey(tabId);
    const isTestOrgMockupStudio =
      testOrgPreview.enabled &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('mockup') === '1' &&
      tabRoot !== 'settings';
    if (isTestOrgMockupStudio) {
      return (
        <ViewErrorBoundary viewName="Canonical Mockup Studio" onRetry={onRefresh}>
          <Suspense
            fallback={
              <div
                role="status"
                aria-busy="true"
                aria-label="Loading Canonical Mockup Studio"
                data-surface-state="loading"
                style={{ width: '100%', flex: 1, minHeight: 0 }}
              >
                <span className="sr-only">Loading Canonical Mockup Studio</span>
              </div>
            }
          >
            <LazyCanonicalMockupStudioSurface />
          </Suspense>
        </ViewErrorBoundary>
      );
    }
    const isCustomStakeholderStore =
      tabId.startsWith('stakeholder-store:') ||
      tabId.startsWith('custom-store:') ||
      tabId.startsWith('custom:');
    const isCharityGridPreview =
      testOrgPreview.enabled &&
      testOrgPreview.charityGridMode &&
      (!effectivePrincipalKind || effectivePrincipalKind === 'nonprofit') &&
      tabRoot !== 'phil' &&
      tabRoot !== 'settings';
    const isNonNonprofitRoom =
      Boolean(effectivePrincipalKind && effectivePrincipalKind !== 'nonprofit') &&
      tabRoot !== 'phil' &&
      tabRoot !== 'settings';

    if (isNonNonprofitRoom || isCustomStakeholderStore || isCharityGridPreview) {
      const resolvedKind = effectivePrincipalKind ?? 'nonprofit';
      return (
        <ViewErrorBoundary viewName="Stakeholder Workspace" onRetry={onRefresh}>
          <Suspense
            fallback={
              <div
                role="status"
                aria-busy="true"
                aria-label="Loading Stakeholder Workspace"
                data-surface-state="loading"
                style={{ width: '100%', flex: 1, minHeight: 0 }}
              >
                <span className="sr-only">Loading Stakeholder Workspace</span>
              </div>
            }
          >
            <LazyStakeholderWorkspaceSurface
              principalKind={resolvedKind}
              principalId={
                workspaceCtx.activePrincipal?.id ?? principalCtx.activePrincipal?.id ?? null
              }
              workspaceScopeId={
                testOrgPreview.enabled
                  ? `${nonprofit?.id ?? 'mind-light-test-nonprofit'}:preview:${resolvedKind}`
                  : (workspaceCtx.workspaceScopeId ??
                    principalCtx.workspaceScopeId ??
                    nonprofit?.id ??
                    null)
              }
              targetNonprofitId={
                workspaceCtx.targetNonprofitId ??
                principalCtx.targetNonprofitId ??
                nonprofit?.id ??
                null
              }
              orgName={
                workspaceCtx.activePrincipal?.displayName ??
                principalCtx.activePrincipal?.displayName ??
                nonprofit?.name ??
                null
              }
              activeTab={tabId}
              setActiveTab={setActiveTab}
              customWorkspaceId={isCustomStakeholderStore ? (tabId.split(':')[1] ?? null) : null}
              testOrgPreviewSampleMode={
                testOrgPreview.enabled ? testOrgPreview.sampleDataEnabled : undefined
              }
            />
          </Suspense>
        </ViewErrorBoundary>
      );
    }

    const denial = resolveAccessDenial({
      tabId,
      allowedTabs,
      profile,
      user,
      team,
      nonprofitId: nonprofit?.id,
      setActiveTab,
    });
    if (denial) return denial;

    const workspaceId = resolveWorkspaceId(tabId);
    const descriptor = getWorkspaceDescriptor(workspaceId);

    if (!descriptor) {
      return (
        <div style={{ color: '#888', textAlign: 'center', marginTop: '10vh' }}>
          <h3 style={{ color: '#1a1a1a', marginBottom: '1rem' }}>Module Not Found</h3>
          <p>This section is currently being optimized for the new infrastructure.</p>
        </div>
      );
    }

    const Body = descriptor.body;
    const params = descriptor.params ? descriptor.params(tabId) : {};
    const shellProps = descriptor.shellProps
      ? descriptor.shellProps({
          setActiveTab,
          selectedEventId,
          setSelectedEventId,
          handleEventPhotoUpload,
          navigate,
          donations,
        })
      : {};

    return (
      <ViewErrorBoundary
        viewName={descriptor.boundary}
        onRetry={descriptor.retryable ? onRefresh : undefined}
      >
        {/* Bodies are lazy so the registry never statically imports a feature
            barrel; two of them import back into @features/dashboard, and a
            static edge there recreates the 2026-08-03 boot cycle. The fallback
            keeps an accessible status region on the calm scene ground without
            flashing intermediate shimmer bars during reloads or tab switches. */}
        <Suspense
          fallback={
            <div
              role="status"
              aria-busy="true"
              aria-label={`Loading ${descriptor.boundary}`}
              data-surface-state="loading"
              style={{ width: '100%', flex: 1, minHeight: 0 }}
            >
              <span className="sr-only">{`Loading ${descriptor.boundary}`}</span>
            </div>
          }
        >
          <Body {...params} {...shellProps} />
        </Suspense>
      </ViewErrorBoundary>
    );
  };

  return (
    <>
      {/* One mounted workspace at a time — avoids N simultaneous heavy subtrees + hooks (was keep-all-visited-mounted).
          The switch is keyed by the tab ROOT so sub-tab moves inside a workspace
          (grants:<id>, settings:<panel>) do not replay the workspace entrance.
          Flex column so the fill transition child can carry the height chain
          down to full-height views (Home, Phil). */}
      <div
        style={{
          width: '100%',
          height: '100%',
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
        }}
      >
        <WorkspaceTabTransition tabKey={getLandingTabKey(activeTab)} speed="fast" fill>
          {renderTab(activeTab)}
        </WorkspaceTabTransition>
      </div>
      {/* No view consumes onInitialReady since the Home convergence (the old
          OverviewView self-signaled); the rAF fallback covers every landing. */}
      {shouldSignalInitialReady && <InitialReadySignal onReady={onInitialReady} />}
    </>
  );
};
