import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';

import { openMemoryHub } from '@lib/openMemoryHub';
import SceneChromeOverlays from './SceneChrome';

const workspaceFlagMock = vi.hoisted(() => ({ philSidePortalEnabled: false }));
const backgroundRunnerMock = vi.hoisted(() => ({ jobs: [] as Array<{ id: string }> }));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => workspaceFlagMock,
}));

// The overlay stubs render nothing but the props this test reads.
vi.mock('@features/knowledge-hub', () => {
  return {
    KnowledgeHub: ({
      isOpen,
      initialTab,
      onClose,
      accentHex,
    }: {
      isOpen: boolean;
      initialTab?: string;
      onClose: () => void;
      accentHex?: string;
    }) =>
      isOpen ? (
        <div
          data-testid="memory-hub"
          data-initial-tab={initialTab ?? 'default'}
          data-accent={accentHex ?? 'none'}
        >
          <button type="button" onClick={onClose}>
            close
          </button>
        </div>
      ) : null,
  };
});
vi.mock('@features/feature-flags', () => ({ useOrgFeatureFlag: () => false }));
vi.mock('@features/files', () => ({ FilesPanel: () => null, IngestSummaryHost: () => null }));
vi.mock('@features/flags', () => ({ FlagItHost: () => null }));
vi.mock('@features/phil', () => ({
  useBackgroundActionRunner: () => backgroundRunnerMock,
  BackgroundActionsPill: ({ setActiveTab }: { setActiveTab: (tabId: string) => void }) => (
    <div data-testid="background-actions-pill-mount">
      <button type="button" onClick={() => setActiveTab('team:board')}>
        Review staged action
      </button>
    </div>
  ),
  FloatingActivityRail: () => null,
  PhilIslandDock: ({
    tabId,
    open,
    onOpenHistory,
  }: {
    tabId: string;
    open: boolean;
    onOpenHistory?: () => void;
  }) => (
    <div data-testid="phil-island-dock" data-tab={tabId} data-open={String(open)}>
      {onOpenHistory ? (
        <button type="button" onClick={onOpenHistory}>
          All conversations
        </button>
      ) : null}
    </div>
  ),
  WorkspaceSidePortal: ({ activeTab }: { activeTab: string }) => (
    <div data-testid="workspace-side-portal-mount" data-tab={activeTab} />
  ),
  accentForTab: (tab: string) => (tab === 'verification' ? '#0f766e' : '#d4af37'),
}));
/** The window stub picks a thread the way the real one does: close, then hand it to Phil. */
vi.mock('@features/chats', () => ({
  ChatsWindow: ({
    open,
    scene,
    onClose,
    onOpenThread,
  }: {
    open: boolean;
    scene?: string;
    onClose: () => void;
    onOpenThread: () => void;
  }) =>
    open ? (
      <div data-testid="chats-window" data-scene={scene}>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenThread();
          }}
        >
          Pick a thread
        </button>
      </div>
    ) : null,
}));

/** The frame's overlay state, with the rail's Memory button beside it. */
function Harness({
  activeTab = 'verification',
  initialPhilOpen = false,
  setActiveTab = vi.fn(),
}: {
  activeTab?: string;
  initialPhilOpen?: boolean;
  setActiveTab?: (tabId: string) => void;
}) {
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [philOpen, setPhilOpen] = useState(initialPhilOpen);
  return (
    <>
      <button type="button" data-testid="rail-memory" onClick={() => setMemoryOpen(true)}>
        Memory
      </button>
      <SceneChromeOverlays
        nonprofit={{ id: 'np-1', name: 'Test Org' }}
        user={null}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        scene="morning"
        memoryOpen={memoryOpen}
        onMemoryOpenChange={setMemoryOpen}
        filesOpen={false}
        onFilesOpenChange={vi.fn()}
        philOpen={philOpen}
        onPhilOpenChange={setPhilOpen}
      />
    </>
  );
}

describe('SceneChromeOverlays memory door', () => {
  it('opens the Memory hub on the tab openMemoryHub names', () => {
    render(<Harness />);
    expect(screen.queryByTestId('memory-hub')).toBeNull();

    act(() => openMemoryHub('audit'));

    expect(screen.getByTestId('memory-hub').getAttribute('data-initial-tab')).toBe('audit');
  });

  it('forgets the requested tab on close, so the rail opens the default', () => {
    render(<Harness />);
    act(() => openMemoryHub('audit'));
    fireEvent.click(screen.getByText('close'));
    expect(screen.queryByTestId('memory-hub')).toBeNull();

    fireEvent.click(screen.getByTestId('rail-memory'));

    expect(screen.getByTestId('memory-hub').getAttribute('data-initial-tab')).toBe('default');
  });

  it('hands the hub the workspace accent off Home, and none on Home', () => {
    const { unmount } = render(<Harness />);
    act(() => openMemoryHub('audit'));
    expect(screen.getByTestId('memory-hub').getAttribute('data-accent')).toBe('#0f766e');
    unmount();

    render(<Harness activeTab="home" />);
    act(() => openMemoryHub('audit'));
    expect(screen.getByTestId('memory-hub').getAttribute('data-accent')).toBe('none');
  });
});

describe('SceneChromeOverlays Phil island', () => {
  it.each(['home', 'financials', 'grants:timeline', 'phil', 'campaigns'])(
    'mounts the island on %s',
    (tab) => {
      render(<Harness activeTab={tab} />);
      expect(screen.getByTestId('phil-island-dock')).toHaveAttribute('data-tab', tab);
    },
  );

  it.each(['settings', 'settings:profile', 'team', 'team:directory'])(
    'mounts no island on %s',
    (tab) => {
      render(<Harness activeTab={tab} />);
      expect(screen.queryByTestId('phil-island-dock')).toBeNull();
    },
  );

  it('carries no top-right account menu or scene toggle any more', () => {
    render(<Harness />);
    expect(document.querySelector('[class*="topRight"]')).toBeNull();
    expect(screen.queryByRole('group', { name: /time of day/i })).toBeNull();
  });
});

describe('SceneChromeOverlays Chats window', () => {
  it('opens only from inside the Phil window: Phil closes and the history window opens', () => {
    render(<Harness initialPhilOpen />);
    const root = document.documentElement;
    expect(root).not.toHaveAttribute('data-ml-rail-overlay');
    expect(screen.getByTestId('phil-island-dock')).toHaveAttribute('data-open', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'All conversations' }));
    expect(screen.getByTestId('chats-window')).toHaveAttribute('data-scene', 'morning');
    expect(screen.getByTestId('phil-island-dock')).toHaveAttribute('data-open', 'false');
    expect(root).toHaveAttribute('data-ml-rail-overlay', 'true');
  });

  it('opens a picked thread in Phil and closes the window', () => {
    render(<Harness initialPhilOpen />);
    fireEvent.click(screen.getByRole('button', { name: 'All conversations' }));
    fireEvent.click(screen.getByRole('button', { name: 'Pick a thread' }));
    expect(screen.queryByTestId('chats-window')).toBeNull();
    expect(screen.getByTestId('phil-island-dock')).toHaveAttribute('data-open', 'true');
    expect(document.documentElement).not.toHaveAttribute('data-ml-rail-overlay');
  });
});

describe('SceneChromeOverlays Side Portal mount', () => {
  it('keeps WorkspaceSidePortal unmounted when philSidePortalEnabled is false', () => {
    workspaceFlagMock.philSidePortalEnabled = false;
    render(<Harness activeTab="donors" />);
    expect(screen.queryByTestId('workspace-side-portal-mount')).toBeNull();
  });

  it('mounts WorkspaceSidePortal across workspace tabs when philSidePortalEnabled is true, except settings', () => {
    workspaceFlagMock.philSidePortalEnabled = true;
    try {
      const { unmount } = render(<Harness activeTab="donors" />);
      expect(screen.getByTestId('workspace-side-portal-mount')).toHaveAttribute(
        'data-tab',
        'donors',
      );
      unmount();

      render(<Harness activeTab="settings:profile" />);
      expect(screen.queryByTestId('workspace-side-portal-mount')).toBeNull();
    } finally {
      workspaceFlagMock.philSidePortalEnabled = false;
    }
  });

  it('keeps BackgroundActionsPill unmounted when idle and mounts it when background jobs exist', () => {
    const setActiveTab = vi.fn();
    backgroundRunnerMock.jobs = [];
    const { rerender } = render(<Harness activeTab="team" setActiveTab={setActiveTab} />);
    expect(screen.queryByTestId('background-actions-pill-mount')).toBeNull();

    backgroundRunnerMock.jobs = [{ id: 'job-1' }];
    try {
      rerender(<Harness activeTab="team" setActiveTab={setActiveTab} />);
      expect(screen.getByTestId('background-actions-pill-mount')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Review staged action' }));
      expect(setActiveTab).toHaveBeenCalledWith('team:board');
    } finally {
      backgroundRunnerMock.jobs = [];
    }
  });
});
