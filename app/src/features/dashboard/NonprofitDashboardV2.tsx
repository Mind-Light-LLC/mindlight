import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { MotionConfig } from 'framer-motion';

import { eventsApi, uploadWorkspaceFile } from '@api';
import { readCachedWorkspaceAiMode, shouldHideInAppPhilChat } from '@lib/workspaceAiModeRuntime';
import { computeAttentionCount } from '@lib/donorAttention';
import { useAuth } from '@contexts/AuthContext';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';
import { WorkspaceProvider } from '@contexts/WorkspaceContext';
import { useSettingsDialogRoute } from '@hooks/useSettingsDialogRoute';
import { useProfile } from '@contexts/UserProfileContext';
import { useDashboardData } from './v2/hooks/useDashboardData';
import { useToast } from '@components/ui/Toast';
import { clearAuthHandoff, readAuthHandoff } from '@lib/auth/authHandoff';
import { DEFAULT_DASHBOARD_TAB, normalizeDashboardTab } from '@lib/dashboardTabs';
import { isDashboardStakeholderKind, resolveWorkspaceScope } from '@lib/stakeholderScope';

import { DonationModal } from '@features/public-giving';
import { DashboardViewManager } from './v2/DashboardViewManager';
import { PhilStateProvider } from '@features/phil';
import { WorkspaceDataProvider } from '@contexts/WorkspaceDataContext';
import { PhilAssistantProvider } from '@contexts/PhilAssistantContext';
import { PhilConversationsProvider } from '@contexts/PhilConversationsContext';
import ServiceDetailModal from './ServiceDetailModal';
import { SettingsDialogHost } from './SettingsDialogHost';
import { V8DashboardFrame } from './v8-rail/V8DashboardFrame';
import { prefetchV8WorkspacePage, scheduleIdleV8Prefetch } from './v8-rail/v8CardPrefetch';

const UNCLAIMED_ID = 'unclaimed-user-dashboard';

const SHELL_NOTICE_BANNER_STYLE: React.CSSProperties = {
  padding: '0.65rem 1rem',
  background: '#FEF3C7',
  borderBottom: '1px solid #F59E0B',
  fontFamily: "'Manrope', sans-serif",
  fontSize: '0.82rem',
  color: '#92400E',
};

const LazyToolkitManagementModal = React.lazy(() =>
  // eslint-disable-next-line no-restricted-syntax -- defer dormant ToolkitManagementModal out of eager NonprofitDashboardV2 shell chunk
  import('@features/dashboard').then((m) => ({ default: m.ToolkitManagementModal })),
);

const NonprofitDashboardV2 = () => {
  const { user } = useAuth();
  const { profile } = useProfile();
  const stakeholder = useStakeholderPrincipal();
  const navigate = useNavigate();

  const idlePrefetchCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => idlePrefetchCleanupRef.current?.(), []);

  const {
    activeTab: storedTab,
    setActiveTab: setStoredTab,
    nonprofit,
    events,
    team,
    tickets,
    rsvps,
    donations,
    volunteers,
    invitations,
    toolkitData,
    fetchDashboardData,
    bootError,
  } = useDashboardData({
    onIdentityResolved: (qc, orgId, tab) => {
      if (typeof navigator !== 'undefined' && navigator.webdriver === true) return;
      if (!orgId || orgId === UNCLAIMED_ID) return;
      prefetchV8WorkspacePage(qc, orgId, tab);
    },
    onBootSettled: (qc, orgId, tab) => {
      idlePrefetchCleanupRef.current?.();
      if (!orgId || orgId === UNCLAIMED_ID) return;
      idlePrefetchCleanupRef.current = scheduleIdleV8Prefetch(qc, orgId, tab);
    },
  });

  // Settings opens as a pop-up over the workspace, never as a page. Every tab
  // setter below is the routed one, so `settings:<panel>` from anywhere (the
  // rail, the account menu, Phil, a deep link) opens the dialog at that panel.
  const {
    workspaceTab: activeTab,
    setWorkspaceTab: setActiveTab,
    settings,
  } = useSettingsDialogRoute(storedTab, setStoredTab);

  // The receipt door (DR-007) for the one write this shell owns, the event
  // gallery upload. Nothing below takes a toast from here any more.
  const toast = useToast();

  // Live stewardship-queue size for the Donors rail badge, computed from the
  // donations already in memory (no extra fetch).
  const donorAttentionCount = useMemo(() => computeAttentionCount(donations), [donations]);

  // Progressive rail gating: a newly iMessage-onboarded org only sees Home
  // and the domains where records have actually been touched; untouched primary
  // domains fold into More until used.
  const populatedTabs = useMemo(() => {
    const tabs = ['home'];
    const np = nonprofit as Record<string, unknown> | null;
    if (donations.length > 0) tabs.push('donors');
    if (
      donations.length > 0 ||
      Number(np?.annual_budget) > 0 ||
      Number(np?.total_revenue) > 0 ||
      Number(np?.total_expenses) > 0
    ) {
      tabs.push('financials');
    }
    if ((Array.isArray(np?.programs) && np.programs.length > 0) || Number(np?.programs_count) > 0) {
      tabs.push('programs');
    }
    if ((Array.isArray(np?.grants) && np.grants.length > 0) || Number(np?.grants_count) > 0) {
      tabs.push('grants');
    }
    if (events.length > 0) tabs.push('events');
    return tabs;
  }, [donations.length, events.length, nonprofit]);

  const [activeServiceModal, setActiveServiceModal] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [isDonationModalOpen, setIsDonationModalOpen] = useState(false);
  // Home's side-rail files button opens the media center (the only existing
  // files surface); other toolkit categories stay dormant.
  const [toolkitModal, setToolkitModal] = useState<'media' | null>(null);

  const [authHandoff, setAuthHandoff] = useState(() => readAuthHandoff());
  // Persisted tab wins over session handoff so InitialReady matches what DashboardViewManager renders.
  // Stale handoffs (e.g. default "phil") must not block dismissal when localStorage still says "team".
  const fallbackLandingTab = shouldHideInAppPhilChat(readCachedWorkspaceAiMode(nonprofit?.id))
    ? 'home'
    : DEFAULT_DASHBOARD_TAB;
  const initialLandingTabRef = useRef(
    normalizeDashboardTab(activeTab || authHandoff?.landingTab || fallbackLandingTab),
  );
  useEffect(() => {
    clearAuthHandoff();
    setAuthHandoff(null);
  }, []);

  const handleEventPhotoUpload = async (file: File | null, eventId: string | null) => {
    if (!file || !eventId || !nonprofit?.id) return;
    try {
      const uploaded = await uploadWorkspaceFile({
        nonprofitId: nonprofit.id,
        file,
        source: 'event_asset',
        discipline: 'events',
        title: file.name,
        sourceRecordId: String(eventId),
      });
      if (uploaded.error || !uploaded.data) {
        throw new Error(uploaded.error?.message ?? 'Upload failed');
      }
      const event = events.find((e) => e.id === eventId);
      const currentGallery = event?.gallery_images || [];
      const { error: updateError } = await eventsApi.updateWhere(
        'nonprofit_events',
        { id: eventId },
        { gallery_images: [...currentGallery, uploaded.data.publicUrl] },
      );
      if (updateError) throw updateError;
      fetchDashboardData();
      toast.success('Event Photo Added.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown upload error';
      console.error('Event upload error:', error);
      toast.error('Upload failed: ' + message);
    }
  };

  const realNonprofitId =
    nonprofit?.id && String(nonprofit.id) !== UNCLAIMED_ID ? String(nonprofit.id) : null;
  const isStakeholderPrincipal =
    Boolean(stakeholder.activePrincipal) && isDashboardStakeholderKind(stakeholder.principalKind);

  const resolvedScope = useMemo(
    () =>
      resolveWorkspaceScope({
        nonprofitId: isStakeholderPrincipal ? null : realNonprofitId,
        activePrincipalId: stakeholder.activePrincipal?.id ?? null,
        targetNonprofitId: stakeholder.targetNonprofitId,
      }),
    [
      isStakeholderPrincipal,
      realNonprofitId,
      stakeholder.activePrincipal?.id,
      stakeholder.targetNonprofitId,
    ],
  );

  const activeNonprofit = nonprofit || {
    id: resolvedScope.workspaceScopeId ?? UNCLAIMED_ID,
    name:
      (isStakeholderPrincipal ? stakeholder.activePrincipal?.displayName : null) ||
      user?.email?.split('@')[0] ||
      'My Nonprofit',
    logo_url: null,
    location: { city: '', state: '' },
    focus_areas: [],
    plan_type: 'free',
  };

  const providerNonprofit = isStakeholderPrincipal && !nonprofit ? null : activeNonprofit;

  const isGlobalNonprofit =
    String((activeNonprofit as { country?: unknown })?.country ?? 'US').toUpperCase() !== 'US';

  const currentUserVolunteerData = user ? volunteers.find((v) => v.user_id === user.id) : null;
  const volunteerConfig = currentUserVolunteerData
    ? { allowed_tabs: currentUserVolunteerData.allowed_tabs }
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <PhilAssistantProvider>
        <WorkspaceProvider
          nonprofit={providerNonprofit}
          team={team}
          volunteerConfig={volunteerConfig}
          refreshWorkspace={fetchDashboardData}
          notify={toast}
          activeDashboardTab={activeTab}
          setActiveDashboardTab={setActiveTab}
        >
          <PhilConversationsProvider>
            {bootError && (
              <div
                style={{
                  ...SHELL_NOTICE_BANNER_STYLE,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                }}
              >
                <span>{bootError}</span>
                <button
                  onClick={() => fetchDashboardData()}
                  style={{
                    background: '#F59E0B',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0.3rem 0.75rem',
                    fontWeight: '700',
                    fontSize: '0.75rem',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  Retry
                </button>
              </div>
            )}
            {isGlobalNonprofit && (
              <div style={SHELL_NOTICE_BANNER_STYLE}>
                This nonprofit is based outside the US, so the Phil workspace is read-only while
                international support is in development. Coming soon.
              </div>
            )}
            <PhilStateProvider>
              <WorkspaceDataProvider
                nonprofit={providerNonprofit}
                user={user}
                team={team}
                events={events}
                donations={donations}
                volunteers={volunteers}
                invitations={invitations}
                rsvps={rsvps}
                tickets={tickets}
                refresh={fetchDashboardData}
                profile={profile}
              >
                <V8DashboardFrame
                  activeTab={activeTab}
                  setActiveTab={setActiveTab}
                  nonprofit={providerNonprofit}
                  donorAttentionCount={donorAttentionCount}
                  populatedTabs={populatedTabs}
                  onStartEventPlanning={() => setActiveTab('events')}
                >
                  <DashboardViewManager
                    activeTab={activeTab}
                    setActiveTab={setActiveTab}
                    nonprofit={activeNonprofit}
                    user={user}
                    profile={profile}
                    team={team}
                    donations={donations}
                    onRefresh={fetchDashboardData}
                    setSelectedEventId={setSelectedEventId}
                    selectedEventId={selectedEventId}
                    setActiveServiceModal={setActiveServiceModal}
                    handleEventPhotoUpload={handleEventPhotoUpload}
                    navigate={navigate}
                    initialLandingTab={initialLandingTabRef.current}
                  />
                  <DonationModal
                    isOpen={isDonationModalOpen}
                    onClose={() => setIsDonationModalOpen(false)}
                    nonprofitId={activeNonprofit.id}
                    nonprofitName={activeNonprofit.name}
                    nonprofitLogo={activeNonprofit.logo_url}
                    fundClassifications={undefined}
                  />

                  {toolkitModal && (
                    <React.Suspense fallback={null}>
                      <LazyToolkitManagementModal
                        type={toolkitModal}
                        data={toolkitData[toolkitModal] || []}
                        onClose={() => setToolkitModal(null)}
                        onRefresh={fetchDashboardData}
                        nonprofitId={activeNonprofit.id}
                      />
                    </React.Suspense>
                  )}

                  <SettingsDialogHost {...settings} />

                  <ServiceDetailModal
                    activeServiceModal={activeServiceModal}
                    setActiveServiceModal={setActiveServiceModal}
                    setActiveTab={setActiveTab}
                    navigate={navigate}
                  />
                </V8DashboardFrame>
              </WorkspaceDataProvider>
            </PhilStateProvider>
          </PhilConversationsProvider>
        </WorkspaceProvider>
      </PhilAssistantProvider>
    </MotionConfig>
  );
};

export default NonprofitDashboardV2;
