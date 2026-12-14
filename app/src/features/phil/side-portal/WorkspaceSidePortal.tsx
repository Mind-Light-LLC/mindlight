// dialog-contract: exempt -- docked flex side-pane workspace column, not a modal dialog
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePhilConversations } from '@contexts/PhilConversationsContext';
import {
  SidePortalArtifactDetailView,
  SidePortalRunLogView,
} from './SidePortalArtifactAndLogViews';
import './sidePortalMotion.css';
import { SidePortalFilesView } from './SidePortalFilesView';
import { SidePortalHeaderBar } from './SidePortalHeaderBar';
import { SidePortalLauncherView } from './SidePortalLauncherView';
import { buildOutboundDocDraft, type OutboundDocKind } from './outboundDocTemplates';
import { SidePortalLiveDraftView } from './SidePortalLiveDraftView';
import { SidePortalTopControls } from './SidePortalTopControls';
import {
  loadOrgDocStyle,
  saveOrgDocStyle,
  type SidePortalDocImage,
  type SidePortalDocStyle,
  type SidePortalNonprofitBrandInput,
} from './sidePortalDocStyle';
import { extractSidePortalArtifacts, extractSidePortalRunLogs } from './sidePortalModel';
import {
  buildPortalColumnStyle,
  sidePortalStyles,
  useCompactSidePortalViewport,
  useSidePortalLayoutSync,
} from './sidePortalStyles';
import {
  openSidePortal,
  type SidePortalArtifactItem,
  type SidePortalLiveDraftPayload,
  type SidePortalTab,
} from './sidePortalTypes';
import { useSidePortalFlagState, useSidePortalLiveDrafts } from './useSidePortalLiveDrafts';
import {
  openExternalPortalUrl,
  upsertLiveDraftTabInList,
  useSidePortalOpenEvents,
} from './useSidePortalOpenEvents';

export { openSidePortal };

const WIDE_STORAGE_KEY = 'ml_side_portal_wide_v1';

export interface WorkspaceSidePortalProps {
  nonprofit: SidePortalNonprofitBrandInput & { id: string; name?: string | null };
  user?: { id?: string; email?: string | null; name?: string | null } | null;
  activeTab: string;
  scene?: 'morning' | 'evening';
  onOpenFiles?: () => void;
  defaultOpen?: boolean;
}

const BASE_TABS: readonly SidePortalTab[] = [
  { id: 'launcher', kind: 'launcher', label: 'Portal' },
  { id: 'run_log', kind: 'run_log', label: 'Run Log' },
];

export function WorkspaceSidePortal({
  nonprofit,
  user = null,
  activeTab,
  scene = 'morning',
  onOpenFiles,
  defaultOpen = false,
}: WorkspaceSidePortalProps) {
  const { conversations } = usePhilConversations();
  const { isCompact, isPhone } = useCompactSidePortalViewport();
  const isTeamChat = activeTab.startsWith('team-chat');
  const [open, setOpen] = useState(defaultOpen);
  const [wide, setWide] = useSidePortalFlagState(WIDE_STORAGE_KEY, false);
  const [activePortalTabId, setActivePortalTabId] = useState('launcher');
  const [showInlineFiles, setShowInlineFiles] = useState(false);
  const [extraTabs, setExtraTabs] = useState<SidePortalTab[]>([]);
  const [orgDocStyle, setOrgDocStyle] = useState<SidePortalDocStyle>(() =>
    loadOrgDocStyle(nonprofit.id, nonprofit),
  );
  const [insertedImages, setInsertedImages] = useState<SidePortalDocImage[]>([]);

  const {
    id: nonprofitId,
    theme_color: nonprofitThemeColor,
    logo_url: nonprofitLogoUrl,
    appearance: nonprofitAppearance,
  } = nonprofit;

  useEffect(() => {
    setOrgDocStyle(
      loadOrgDocStyle(nonprofitId, {
        id: nonprofitId,
        theme_color: nonprofitThemeColor,
        logo_url: nonprofitLogoUrl,
        appearance: nonprofitAppearance,
      }),
    );
  }, [nonprofitId, nonprofitThemeColor, nonprofitLogoUrl, nonprofitAppearance]);

  const handleUpdateOrgDocStyle = useCallback(
    (next: SidePortalDocStyle) => {
      setOrgDocStyle(next);
      saveOrgDocStyle(nonprofit.id, next);
    },
    [nonprofit.id],
  );
  const {
    liveDrafts,
    liveDraftArtifacts,
    upsertLiveDraft,
    updateLiveDraft,
    hydrateOrgArtifact,
    advanceDraftLifecycle,
    saveDraftCheckpoint,
  } = useSidePortalLiveDrafts(nonprofit.id);

  useEffect(() => {
    if (!isTeamChat) return undefined;
    setOpen(false);
    document.documentElement.setAttribute('data-ml-chat-foot', 'true');
    return () => document.documentElement.removeAttribute('data-ml-chat-foot');
  }, [isTeamChat]);

  const effectiveOpen = open && !isTeamChat;

  const conversationArtifacts = useMemo(
    () => extractSidePortalArtifacts(conversations),
    [conversations],
  );
  const artifacts = useMemo(
    () => [...liveDraftArtifacts, ...conversationArtifacts],
    [liveDraftArtifacts, conversationArtifacts],
  );
  const runLogs = useMemo(() => extractSidePortalRunLogs(conversations), [conversations]);

  useSidePortalLayoutSync(effectiveOpen, wide, isCompact);

  const pushUniqueExtraTab = useCallback((tab: SidePortalTab) => {
    setExtraTabs((prev) => (prev.some((t) => t.id === tab.id) ? prev : [...prev, tab]));
    setActivePortalTabId(tab.id);
    setOpen(true);
  }, []);

  const openLiveDraftTab = useCallback(
    (incoming: SidePortalLiveDraftPayload) => {
      const merged = upsertLiveDraft(incoming);
      setExtraTabs((prev) => upsertLiveDraftTabInList(prev, merged).tabs);
      setActivePortalTabId(`draft-${merged.id}`);
      setOpen(true);
    },
    [upsertLiveDraft],
  );

  const openArtifactTab = useCallback(
    (item: SidePortalArtifactItem) => {
      if (item.liveDraftId && liveDrafts[item.liveDraftId]) {
        openLiveDraftTab(liveDrafts[item.liveDraftId]);
        return;
      }
      const fallbackTab: SidePortalTab = {
        id: `artifact:${item.id}`,
        kind: 'artifact',
        label: item.domainLabel,
        artifactId: item.id,
      };
      if (item.orgArtifactId) {
        void hydrateOrgArtifact(item.orgArtifactId).then((hydrated) => {
          if (hydrated) openLiveDraftTab(hydrated);
          else pushUniqueExtraTab(fallbackTab);
        });
        return;
      }
      pushUniqueExtraTab(fallbackTab);
    },
    [hydrateOrgArtifact, liveDrafts, openLiveDraftTab, pushUniqueExtraTab],
  );

  const closeExtraTab = useCallback((tabId: string) => {
    setExtraTabs((prev) => prev.filter((t) => t.id !== tabId));
    setActivePortalTabId((curr) => (curr === tabId ? 'launcher' : curr));
  }, []);

  useSidePortalOpenEvents({
    liveDraftArtifacts,
    liveDrafts,
    setOpen,
    setWide,
    setActivePortalTabId,
    openExternalUrl: openExternalPortalUrl,
    openLiveDraftTab,
    upsertLiveDraft,
    suppressOpen: isTeamChat,
  });

  const allTabs = useMemo(() => [...BASE_TABS, ...extraTabs], [extraTabs]);
  const activeTabObj = allTabs.find((t) => t.id === activePortalTabId) ?? BASE_TABS[0];

  return (
    <>
      <SidePortalTopControls
        activeTab={activeTab}
        open={effectiveOpen}
        artifactCount={artifacts.length}
        onToggleOpen={() => setOpen((prev) => !prev)}
      />

      <aside
        className="ml-sp-column"
        data-testid={effectiveOpen ? 'workspace-side-portal' : undefined}
        data-sp-open={effectiveOpen ? 'true' : 'false'}
        data-sp-scene={scene}
        aria-label="Workspace Side Portal"
        aria-hidden={!effectiveOpen || undefined}
        style={buildPortalColumnStyle(wide, isCompact, isPhone)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
      >
        {effectiveOpen ? (
          <SidePortalHeaderBar
            allTabs={allTabs}
            activeTabId={activeTabObj.id}
            wide={wide}
            onSelectTab={(tabId) => {
              setShowInlineFiles(false);
              setActivePortalTabId(tabId);
            }}
            onCloseExtraTab={closeExtraTab}
            onToggleWide={() => setWide((w) => !w)}
            onCollapseOrClose={() => setOpen(false)}
          />
        ) : null}

        <div style={effectiveOpen ? sidePortalStyles.portalBody : { display: 'none' }}>
          {effectiveOpen && activeTabObj.kind === 'launcher' && showInlineFiles ? (
            <SidePortalFilesView
              nonprofitId={nonprofit.id}
              onBack={() => setShowInlineFiles(false)}
              onMatchReportStyle={(item) => {
                handleUpdateOrgDocStyle({ ...orgDocStyle, matchedSourceName: item.title });
              }}
              onSetOrgLogo={(item) => {
                if (item.url) {
                  handleUpdateOrgDocStyle({ ...orgDocStyle, logoDataUrl: item.url });
                }
              }}
              onInsertImage={(item) => {
                if (item.url) {
                  setInsertedImages((prev) => [
                    ...prev,
                    { id: `lib-${item.id}-${Date.now()}`, src: item.url!, alt: item.title },
                  ]);
                }
              }}
            />
          ) : null}
          {effectiveOpen && activeTabObj.kind === 'launcher' && !showInlineFiles ? (
            <SidePortalLauncherView
              artifacts={artifacts}
              onNavigateUrl={openExternalPortalUrl}
              onOpenRunLog={() => setActivePortalTabId('run_log')}
              onOpenFiles={() => {
                setShowInlineFiles(true);
                void onOpenFiles;
              }}
              onCreateOutboundDoc={(kind: OutboundDocKind) => {
                setShowInlineFiles(false);
                openLiveDraftTab(buildOutboundDocDraft(kind, nonprofit.name));
              }}
              onSelectArtifact={(item) => {
                setShowInlineFiles(false);
                openArtifactTab(item);
              }}
            />
          ) : null}
          {effectiveOpen && activeTabObj.kind === 'run_log' ? (
            <SidePortalRunLogView logs={runLogs} />
          ) : null}
          {effectiveOpen && activeTabObj.kind === 'artifact' ? (
            <SidePortalArtifactDetailView
              artifact={artifacts.find((a) => a.id === activeTabObj.artifactId) ?? null}
              onOpenUrl={openExternalPortalUrl}
            />
          ) : null}
          {effectiveOpen && activeTabObj.kind === 'live_draft' ? (
            <SidePortalLiveDraftView
              draft={
                activeTabObj.liveDraftId ? (liveDrafts[activeTabObj.liveDraftId] ?? null) : null
              }
              nonprofitId={nonprofit.id}
              orgName={nonprofit.name}
              user={user}
              docStyle={orgDocStyle}
              onDocStyleChange={handleUpdateOrgDocStyle}
              externalImages={insertedImages}
              onRemoveExternalImage={(id) =>
                setInsertedImages((prev) => prev.filter((img) => img.id !== id))
              }
              onUpdateDraft={updateLiveDraft}
              onAdvanceLifecycle={advanceDraftLifecycle}
              onSaveCheckpoint={saveDraftCheckpoint}
            />
          ) : null}
        </div>
      </aside>
    </>
  );
}
