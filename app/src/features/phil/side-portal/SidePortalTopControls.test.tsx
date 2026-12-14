import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceDataProvider } from '@contexts/WorkspaceDataContext';
import { SidePortalTopControls } from './SidePortalTopControls';

describe('SidePortalTopControls', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
    vi.clearAllMocks();
  });

  it('portals only Side Portal opener into .v8Tools without a duplicate right refresh button, hides the passive freshness pill while forwarding its text to tab-refresh-btn tooltip, and restores on unmount', () => {
    const host = document.createElement('div');
    host.setAttribute('data-page', 'donors');
    host.innerHTML =
      '<header><div><h1>Donors</h1></div><div data-testid="v8-tools-slot"><span data-testid="passive-fresh"><i aria-hidden="true"></i>Updated just now</span><button type="button" data-testid="tab-refresh-btn" title="Refresh tab"></button></div></header>';
    document.body.appendChild(host);

    const refreshMock = vi.fn();
    const queryClient = new QueryClient();
    const onToggleOpen = vi.fn();

    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <WorkspaceDataProvider
          nonprofit={{ id: 'np-1' }}
          user={{ id: 'u-1' }}
          profile={null}
          team={[]}
          events={[]}
          donations={[]}
          volunteers={[]}
          invitations={[]}
          rsvps={[]}
          tickets={[]}
          refresh={refreshMock}
        >
          <SidePortalTopControls
            activeTab="donors"
            open={false}
            artifactCount={3}
            onToggleOpen={onToggleOpen}
          />
        </WorkspaceDataProvider>
      </QueryClientProvider>,
    );

    const toolsSlot = screen.getByTestId('v8-tools-slot');
    const passiveFresh = screen.getByTestId('passive-fresh');
    const tabRefreshBtn = screen.getByTestId('tab-refresh-btn');
    const openerBtn = screen.getByTestId('side-portal-opener');

    expect(passiveFresh.style.display).toBe('none');
    expect(screen.queryByTestId('workspace-top-refresh')).toBeNull();
    expect(tabRefreshBtn).toHaveAttribute('title', 'Updated just now · Refresh tab');
    expect(toolsSlot.contains(openerBtn)).toBe(true);
    expect(screen.queryByTestId('workspace-top-controls-bar')).toBeNull();

    expect(openerBtn).toHaveAttribute('aria-expanded', 'false');
    expect(openerBtn).toHaveAttribute('aria-label', 'Open Side Portal');
    expect(openerBtn).toHaveAttribute('title', 'Side Portal (Cmd+.)');
    expect(openerBtn.textContent).toBe('3');

    fireEvent.click(openerBtn);
    expect(onToggleOpen).toHaveBeenCalledTimes(1);

    unmount();
    expect(passiveFresh.style.display).toBe('');
  });

  it('portals only Refresh into team-chat-header-actions and hides Side Portal opener on team-chat', () => {
    const chatHeader = document.createElement('div');
    chatHeader.setAttribute('data-testid', 'team-chat-header-actions');
    document.body.appendChild(chatHeader);

    render(
      <SidePortalTopControls
        activeTab="team-chat:general"
        open={false}
        artifactCount={2}
        onToggleOpen={vi.fn()}
      />,
    );

    const refreshBtn = screen.getByTestId('workspace-top-refresh');
    expect(chatHeader.contains(refreshBtn)).toBe(true);
    expect(refreshBtn).toHaveAttribute('aria-label', 'Refresh workspace');
    expect(screen.queryByTestId('side-portal-opener')).toBeNull();
  });

  it('renders Side Portal opener inline in top-right bar without a duplicate refresh button and attaches when .v8Tools mounts', async () => {
    render(
      <SidePortalTopControls
        activeTab="grants"
        open={true}
        artifactCount={0}
        onToggleOpen={vi.fn()}
      />,
    );

    const bar = screen.getByTestId('workspace-top-controls-bar');
    const openerBtn = screen.getByTestId('side-portal-opener');
    expect(screen.queryByTestId('workspace-top-refresh')).toBeNull();
    expect(bar.contains(openerBtn)).toBe(true);
    expect(openerBtn).toHaveAttribute('aria-expanded', 'true');
    expect(openerBtn).toHaveAttribute('aria-label', 'Close Side Portal');
    expect(openerBtn.textContent).toBe('');

    const host = document.createElement('div');
    host.setAttribute('data-page', 'grants');
    host.innerHTML = '<header><div></div><div data-testid="dynamic-v8-tools"></div></header>';
    await act(async () => {
      document.body.appendChild(host);
    });

    await waitFor(() => {
      expect(
        screen.getByTestId('dynamic-v8-tools').contains(screen.getByTestId('side-portal-opener')),
      ).toBe(true);
    });
  });
});
