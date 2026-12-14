import React, { Suspense, useEffect, useRef, useState } from 'react';
import { TaskResultHost } from '@features/agent-tasks';
import { ChatsWindow } from '@features/chats';
import { useOrgFeatureFlag } from '@features/feature-flags';
import { FilesPanel, IngestSummaryHost } from '@features/files';
import { FlagItHost } from '@features/flags';
import { KnowledgeHub } from '@features/knowledge-hub';
import {
  accentForTab,
  BackgroundActionsPill,
  FloatingActivityRail,
  PhilIslandDock,
  useBackgroundActionRunner,
  WorkspaceSidePortal,
} from '@features/phil';
import { useWorkspaceAiModeRuntime } from '@lib/workspaceAiModeRuntime';
import { useWorkspace } from '@contexts/WorkspaceContext';
import type { MlScene } from '@hooks/useMlScene';
import {
  OPEN_MEMORY_HUB_EVENT,
  type MemoryHubTab,
  type OpenMemoryHubDetail,
} from '@lib/openMemoryHub';
import { useRailOverlayClaim } from '@lib/railOverlayClaim';

/** Tab ids that render the Today briefing, which takes no workspace accent. */
export const SCENE_HOME_TABS = new Set(['home', 'overview', 'trail', 'about', 'impact']);

/**
 * Tab ids with no Phil pill bar. Settings is the one surface where a chat
 * makes no sense, and Team's own channel owns its bottom edge (founder
 * answers 2026-10-27). Every other tab, Home included, mounts the island here.
 */
export const SCENE_TABS_WITHOUT_ISLAND = new Set(['settings', 'team']);

export interface SceneChromeOverlaysProps {
  nonprofit: { id: string; name?: string | null };
  user: { id?: string; email?: string | null; name?: string | null } | null;
  activeTab: string;
  setActiveTab: (tabId: string) => void;
  scene: MlScene;
  memoryOpen: boolean;
  onMemoryOpenChange: (open: boolean) => void;
  filesOpen: boolean;
  onFilesOpenChange: (open: boolean) => void;
  philOpen: boolean;
  onPhilOpenChange: (open: boolean) => void;
  philOpenTo?: 'chat' | 'history';
}

/**
 * The scene shell's floating chrome: the Phil island on every tab but Settings
 * and Team, Phil's conversation-history window (opened from inside the Phil
 * sheet), the Memory and files hub, the Files window, and the flag-it door.
 */
function SceneChromeOverlays({
  nonprofit,
  user,
  activeTab,
  setActiveTab,
  scene,
  memoryOpen,
  onMemoryOpenChange,
  filesOpen,
  onFilesOpenChange,
  philOpen,
  onPhilOpenChange,
}: SceneChromeOverlaysProps) {
  const ws = useWorkspace() as { philSidePortalEnabled?: boolean };
  const aiMode = useWorkspaceAiModeRuntime(nonprofit.id || null);
  const hasBackgroundJobs = useBackgroundActionRunner().jobs.length > 0;
  const agentTasksEnabled = useOrgFeatureFlag('agent_tasks', nonprofit.id || null);
  const rootTab = activeTab.split(':')[0];
  const lastTabRef = useRef<string>(rootTab);
  const [previousWorkspaceTab, setPreviousWorkspaceTab] = useState<string | null>(null);
  const isHomeTab = SCENE_HOME_TABS.has(rootTab);

  useEffect(() => {
    if (lastTabRef.current !== rootTab) {
      if (!SCENE_HOME_TABS.has(lastTabRef.current)) {
        setPreviousWorkspaceTab(lastTabRef.current);
      }
      lastTabRef.current = rootTab;
    }
  }, [rootTab]);
  const showIsland = !SCENE_TABS_WITHOUT_ISLAND.has(rootTab) && !aiMode.hideInAppChat;
  const showSidePortal = Boolean(ws?.philSidePortalEnabled) && rootTab !== 'settings';
  const [orgRecordMounted, setOrgRecordMounted] = useState(false);
  const [chatsOpen, setChatsOpen] = useState(false);

  useEffect(() => {
    if (!isHomeTab || typeof document === 'undefined') {
      setOrgRecordMounted(false);
      return undefined;
    }
    const sync = () =>
      setOrgRecordMounted(Boolean(document.querySelector('[data-testid="org-record-home"]')));
    sync();
    if (typeof MutationObserver === 'undefined') return undefined;
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [isHomeTab]);

  // A body asking for the Memory hub (`openMemoryHub`) comes through the same
  // door as the rail's Memory and files button, with the tab it named. Closing
  // forgets the tab, so the next rail open lands on the hub's own default.
  const [memoryTab, setMemoryTab] = useState<MemoryHubTab | undefined>(undefined);
  // The history window covers the page, the Phil bar included, so the bar steps
  // back while it is open (`railOverlayClaim`).
  useRailOverlayClaim(chatsOpen);
  // The Phil window's history button: one modal at a time, so Phil closes and
  // the history window opens; picking a thread there opens Phil again on it.
  const openChatsFromPhil = () => {
    onPhilOpenChange(false);
    setChatsOpen(true);
  };

  useEffect(() => {
    const open = (event: Event) => {
      setMemoryTab((event as CustomEvent<OpenMemoryHubDetail>).detail?.tab);
      onMemoryOpenChange(true);
    };
    window.addEventListener(OPEN_MEMORY_HUB_EVENT, open);
    return () => window.removeEventListener(OPEN_MEMORY_HUB_EVENT, open);
  }, [onMemoryOpenChange]);

  return (
    <>
      {showIsland && (!orgRecordMounted || philOpen) ? (
        <PhilIslandDock
          nonprofit={nonprofit}
          user={user}
          tabId={activeTab}
          scene={scene}
          hideCapsule={orgRecordMounted}
          open={philOpen}
          onOpenChange={onPhilOpenChange}
          onOpenHistory={openChatsFromPhil}
        />
      ) : null}

      <FlagItHost nonprofitId={nonprofit.id} />
      <TaskResultHost nonprofitId={nonprofit.id} userId={user?.id ?? null} />

      <ChatsWindow
        open={chatsOpen}
        onClose={() => setChatsOpen(false)}
        nonprofitId={nonprofit.id}
        userId={user?.id ?? null}
        scene={scene}
        onOpenThread={() => onPhilOpenChange(true)}
      />

      <FilesPanel nonprofit={nonprofit} open={filesOpen} onClose={() => onFilesOpenChange(false)} />
      <IngestSummaryHost nonprofitId={nonprofit.id} />
      {agentTasksEnabled ? (
        <Suspense fallback={null}>
          <FloatingActivityRail
            activeTab={activeTab}
            previousWorkspaceTab={previousWorkspaceTab}
            setActiveTab={setActiveTab}
            onNewChat={() => onPhilOpenChange(true)}
          />
        </Suspense>
      ) : hasBackgroundJobs ? (
        <Suspense fallback={null}>
          <BackgroundActionsPill setActiveTab={setActiveTab} />
        </Suspense>
      ) : null}
      <KnowledgeHub
        isOpen={memoryOpen}
        onClose={() => {
          setMemoryTab(undefined);
          onMemoryOpenChange(false);
        }}
        nonprofitId={nonprofit.id}
        initialTab={memoryTab}
        setActiveTab={setActiveTab}
        accentHex={isHomeTab ? undefined : accentForTab(rootTab)}
      />

      {showSidePortal ? (
        <Suspense fallback={null}>
          <WorkspaceSidePortal
            nonprofit={nonprofit}
            user={user}
            activeTab={activeTab}
            scene={scene}
            onOpenFiles={() => onFilesOpenChange(true)}
          />
        </Suspense>
      ) : null}
    </>
  );
}

export default SceneChromeOverlays;
