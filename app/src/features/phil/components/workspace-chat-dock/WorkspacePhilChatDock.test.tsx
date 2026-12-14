import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { useState } from 'react';
import { WorkspacePhilChatDock } from './WorkspacePhilChatDock';

// The live chat surface owns its data; covered by its own tests. The mock is a
// probe for the host-workspace context and the composer-docked accessory, so
// the dock's wiring is locked.
vi.mock('../../PhilView', async () => {
  const { usePhilHostWorkspace } = await import('../../contexts/PhilHostWorkspaceContext');
  const PhilViewProbe = (props: { composerTopAccessory?: React.ReactNode }) => {
    const host = usePhilHostWorkspace();
    return (
      <div
        data-testid="phil-view-dock"
        data-host-workspace={host?.modeKey ?? ''}
        data-host-entity={host?.entityId ?? ''}
      >
        {props.composerTopAccessory}
      </div>
    );
  };
  return { default: PhilViewProbe };
});

const archiveConversationMock = vi.fn();
const setActiveConversationIdMock = vi.fn();
vi.mock('@contexts/PhilConversationsContext', () => ({
  usePhilConversations: () => ({
    activeConversationId: 'conv-active-123',
    setActiveConversationId: setActiveConversationIdMock,
    archiveConversation: archiveConversationMock,
  }),
}));

// The Knowledge Hub owns its data; covered by its own tests.
vi.mock('@features/knowledge-hub', () => ({
  KnowledgeHub: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="knowledge-hub" /> : null,
}));

vi.mock('@features/files', () => ({
  FilesPanel: ({ open }: { open: boolean }) => (open ? <div data-testid="files-panel" /> : null),
}));

vi.mock('@api', () => ({}));

const ORG = { id: 'org-1', name: 'Test Org' };

/** Harness owning the collapsed state, like HomeView / DashboardFrame do. */
function DockHarness({ tabId }: { tabId: string }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <WorkspacePhilChatDock
      nonprofit={ORG}
      user={{ id: 'user-1' }}
      tabId={tabId}
      width={420}
      collapsed={collapsed}
      onCollapsedChange={setCollapsed}
      setActiveTab={vi.fn()}
    />
  );
}

describe('WorkspacePhilChatDock', () => {
  beforeEach(() => {
    archiveConversationMock.mockReset();
    setActiveConversationIdMock.mockReset();
  });

  it('renders the live Phil view with the window chip', () => {
    render(<DockHarness tabId="grants" />);
    const probe = screen.getByTestId('phil-view-dock');
    expect(probe).toBeInTheDocument();
    expect(screen.getByTestId('workspace-chat-dock-window-chip')).toHaveTextContent('Grants');
    // The autonomy selector was removed: it was a localStorage-only control
    // that promised a safety guarantee nothing enforced. Nothing docks onto the
    // composer now, so the accessory slot stays empty.
    expect(screen.queryByText('Autonomy')).not.toBeInTheDocument();
  });

  it('provides the hosting window ROOT mode key to the chat subtree (pageContext seam)', () => {
    // The send path reads this context and forwards it to the Edge as the
    // turn's pageContext; a suffixed tab id must reduce to its root segment.
    render(<DockHarness tabId="grants:1f2e3d" />);
    expect(screen.getByTestId('phil-view-dock')).toHaveAttribute('data-host-workspace', 'grants');
  });

  it('provides the open record id to the chat subtree (entity deixis seam)', () => {
    // `grants:<uuid>` carries the record; a bare tab, a deep surface route and
    // a SUB-TAB do not. The fixture is a uuid because that is the shape every
    // addressable record actually has, and since D1.5b the same two-segment
    // form also addresses sub-tabs, so shape is the only thing separating them.
    const applicationId = '4f1c2a90-8b3e-4d21-9c77-1a5e6b0d2f88';
    render(<DockHarness tabId={`grants:${applicationId}`} />);
    expect(screen.getByTestId('phil-view-dock')).toHaveAttribute('data-host-entity', applicationId);
  });

  it('provides no entity when the second segment is a sub-tab', () => {
    // Between 2026-09-02 and 2026-09-04 this reported record id "applications",
    // and the Edge prompt then told the model to resolve "this one" against it.
    render(<DockHarness tabId="grants:applications" />);
    expect(screen.getByTestId('phil-view-dock')).toHaveAttribute('data-host-entity', '');
  });

  it('provides no entity for a bare tab id', () => {
    render(<DockHarness tabId="donors" />);
    expect(screen.getByTestId('phil-view-dock')).toHaveAttribute('data-host-entity', '');
  });

  it('labels the window chip per tab (financials reads as Finance)', () => {
    render(<DockHarness tabId="financials" />);
    expect(screen.getByTestId('workspace-chat-dock-window-chip')).toHaveTextContent('Finance');
  });

  it('handles collapsing and expanding the chat pane', () => {
    render(<DockHarness tabId="donors" />);

    fireEvent.click(screen.getByTitle('Collapse Chat'));
    expect(screen.queryByTitle('Collapse Chat')).toBeNull();
    expect(screen.getByTitle('Expand Phil Chat')).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Expand Phil Chat'));
    expect(screen.getByTitle('Collapse Chat')).toBeInTheDocument();
  });

  it('new conversation clears the active thread without archiving (stays in Recents)', async () => {
    render(<DockHarness tabId="home" />);

    fireEvent.click(screen.getByTitle('New conversation'));

    await waitFor(() => {
      expect(setActiveConversationIdMock).toHaveBeenCalledWith(null);
    });
    // The prior thread is NOT archived, so it remains visible in Recents.
    expect(archiveConversationMock).not.toHaveBeenCalled();
  });

  it('opens the Knowledge Hub from the Brain icon', () => {
    render(<DockHarness tabId="programs" />);
    expect(screen.queryByTestId('knowledge-hub')).toBeNull();
    fireEvent.click(screen.getByTitle('Organizational knowledge'));
    expect(screen.getByTestId('knowledge-hub')).toBeInTheDocument();
  });

  it('opens the workspace files panel from the folder icon', () => {
    render(<DockHarness tabId="verification" />);
    expect(screen.queryByTestId('files-panel')).toBeNull();
    fireEvent.click(screen.getByTitle('Workspace files'));
    expect(screen.getByTestId('files-panel')).toBeInTheDocument();
  });
});
