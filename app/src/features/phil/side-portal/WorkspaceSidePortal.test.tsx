import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceSidePortal, openSidePortal } from './WorkspaceSidePortal';

const conversationsMock = vi.hoisted(() => ({
  conversations: [
    {
      id: 'conv-1',
      title: 'CDC Grant Check',
      updatedAt: '2026-11-23T16:30:00.000Z',
      messages: [
        {
          id: 'msg-a1',
          role: 'assistant',
          content: 'Matched CDC NIOSH U54.',
          eventDraft: {
            title: 'Spring Family & Farm Safety Fair',
            date: '2026-12-12',
            location: 'Harbor Pavilion',
          },
          steps: [{ label: 'Verified 501(c)(3) standing', status: 'done' }],
          citations: [{ label: 'FY25 Form 990' }],
        },
      ],
    },
  ] as unknown[],
}));

vi.mock('@contexts/PhilConversationsContext', () => ({
  usePhilConversations: () => ({
    conversations: conversationsMock.conversations,
    activeConversationId: 'conv-1',
    setActiveConversationId: vi.fn(),
  }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ isAdminOrFounder: true }),
}));

vi.mock('@api', () => ({
  assistantActions: {
    executeWorkItem: vi.fn().mockResolvedValue({ success: true, data: {}, message: 'Sent.' }),
  },
  financialsApi: {
    markDonationThanked: vi.fn().mockResolvedValue({ data: {}, error: null }),
  },
}));

vi.mock('@api/domains/googleWorkspace', () => ({
  default: {
    checkGoogleConnection: vi.fn().mockResolvedValue({ connected: false }),
    getGoogleAuthUrl: vi.fn().mockResolvedValue('https://accounts.google.com/o/oauth2/auth'),
  },
  checkGoogleConnection: vi.fn().mockResolvedValue({ connected: false }),
  getGoogleAuthUrl: vi.fn().mockResolvedValue('https://accounts.google.com/o/oauth2/auth'),
}));

vi.mock('@api/domains/intelligence/philChatNdjsonStream', () => ({
  fetchPhilChatNdjsonStream: vi.fn().mockResolvedValue({
    status: 'completed',
    message: { text: 'Streamed stewardship note from Phil.', citations: ['Gift #101'] },
  }),
}));

describe('WorkspaceSidePortal', () => {
  const defaultConversations = conversationsMock.conversations;

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    conversationsMock.conversations = defaultConversations;
    window.sessionStorage.clear();
    document.documentElement.style.removeProperty('--ml-side-portal-width');
    document.documentElement.removeAttribute('data-side-portal-open');
    document.documentElement.removeAttribute('data-ml-chat-foot');
  });

  it('closes Side Portal and sets data-ml-chat-foot on team-chat, clearing it on leave and unmount', () => {
    const { rerender, unmount } = render(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="donors"
        scene="morning"
        defaultOpen
      />,
    );
    expect(screen.getByTestId('workspace-side-portal')).toBeInTheDocument();
    expect(document.documentElement).not.toHaveAttribute('data-ml-chat-foot');

    rerender(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="team-chat:general"
        scene="morning"
        defaultOpen
      />,
    );
    expect(screen.queryByTestId('workspace-side-portal')).toBeNull();
    expect(document.documentElement).toHaveAttribute('data-ml-chat-foot', 'true');

    rerender(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="grants"
        scene="morning"
        defaultOpen
      />,
    );
    expect(document.documentElement).not.toHaveAttribute('data-ml-chat-foot');

    rerender(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="team-chat"
        scene="morning"
        defaultOpen
      />,
    );
    expect(document.documentElement).toHaveAttribute('data-ml-chat-foot', 'true');
    unmount();
    expect(document.documentElement).not.toHaveAttribute('data-ml-chat-foot');
  });

  it('toggles from the top-right opener, updates --ml-side-portal-width in standard and wide modes, and closes cleanly', () => {
    render(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="donors"
        scene="morning"
      />,
    );

    expect(document.documentElement.style.getPropertyValue('--ml-side-portal-width')).toBe('0px');
    const opener = screen.getByTestId('side-portal-opener');
    expect(opener.textContent).toBe('1');

    fireEvent.click(opener);
    expect(screen.getByTestId('workspace-side-portal')).toBeInTheDocument();
    expect(document.documentElement.style.getPropertyValue('--ml-side-portal-width')).toBe('540px');

    fireEvent.click(screen.getByTestId('side-portal-width-toggle'));
    expect(document.documentElement.style.getPropertyValue('--ml-side-portal-width')).toBe('760px');

    fireEvent.click(screen.getByTestId('side-portal-close'));
    expect(screen.queryByTestId('workspace-side-portal')).toBeNull();
    expect(document.documentElement.style.getPropertyValue('--ml-side-portal-width')).toBe('0px');
  });

  it('opens external URLs safely in a real browser tab without rendering an iframe Browser tab', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="donors"
        scene="evening"
        defaultOpen
      />,
    );

    expect(screen.queryByRole('tab', { name: /Browser/i })).toBeNull();

    const omniInput = screen.getByLabelText(/search artifacts, documents, or enter a url/i);
    fireEvent.change(omniInput, { target: { value: 'grants.gov/search-results-detail/358104' } });
    fireEvent.submit(omniInput.closest('form')!);

    expect(openSpy).toHaveBeenCalledWith(
      'https://grants.gov/search-results-detail/358104',
      '_blank',
      'noopener,noreferrer',
    );
    expect(screen.queryByTestId('side-portal-browser-view')).toBeNull();
  });

  it('scopes Side Portal strictly to artifacts, documents, files, and run outputs without mounting card workbench slots or setup action forms', () => {
    const onOpenFiles = vi.fn();
    render(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="financials"
        scene="morning"
        onOpenFiles={onOpenFiles}
        defaultOpen
      />,
    );

    expect(document.getElementById('ml-side-portal-card-workbench-slot')).toBeNull();
    expect(screen.queryByTestId('side-portal-card-workbench-slot')).toBeNull();
    expect(screen.queryByTestId('side-portal-quick-setup-goal')).toBeNull();
    expect(screen.queryByTestId('side-portal-setup-view')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Open Workspace File/i }));
    expect(screen.getByTestId('side-portal-files-view')).toBeInTheDocument();
    expect(onOpenFiles).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('side-portal-files-back'));

    fireEvent.click(screen.getByText('Spring Family & Farm Safety Fair'));
    expect(screen.getByTestId('side-portal-artifact-view')).toBeInTheDocument();
    expect(screen.getByText(/Cited sources: FY25 Form 990/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Configure Inputs/i })).toBeNull();
  });

  it('does not open when card_workbench or setupKind events are dispatched', () => {
    render(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="financials"
        scene="morning"
      />,
    );

    act(() => {
      openSidePortal({
        tab: 'card_workbench',
        cardWorkbench: { key: 'finances-funds', title: 'Funds & Grants', page: 'financials' },
      });
      openSidePortal({ setupKind: 'grant' });
    });

    expect(screen.queryByTestId('workspace-side-portal')).toBeNull();
  });

  it('does not persist open=true across reloads, does not auto-open on background artifacts, and auto-closes on team-chat', () => {
    const { rerender, unmount } = render(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="donors"
        scene="morning"
      />,
    );

    // Background conversation artifact growth never force-opens Side Portal
    conversationsMock.conversations = [
      {
        id: 'conv-2',
        title: 'New Thread',
        updatedAt: '2026-11-24T12:00:00.000Z',
        messages: [
          {
            id: 'msg-a2',
            role: 'assistant',
            content: 'New goal draft.',
            goalDraft: { title: 'FY27 Reserve Goal' },
          },
        ],
      },
      ...defaultConversations,
    ];
    rerender(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="donors"
        scene="morning"
      />,
    );
    expect(screen.queryByTestId('workspace-side-portal')).toBeNull();
    expect(screen.getByTestId('side-portal-opener').textContent).toBe('2');

    // Open with Cmd+.
    fireEvent.keyDown(window, { key: '.', metaKey: true });
    expect(screen.getByTestId('workspace-side-portal')).toBeInTheDocument();

    // Navigating to team-chat auto-closes and hides the opener
    rerender(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="team-chat"
        scene="morning"
      />,
    );
    expect(screen.queryByTestId('workspace-side-portal')).toBeNull();
    expect(screen.queryByTestId('side-portal-opener')).toBeNull();

    // Remounting after reload starts closed (open is not restored from storage)
    rerender(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="grants"
        scene="morning"
      />,
    );
    fireEvent.click(screen.getByTestId('side-portal-opener'));
    expect(screen.getByTestId('workspace-side-portal')).toBeInTheDocument();
    unmount();

    render(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="grants"
        scene="morning"
      />,
    );
    expect(screen.queryByTestId('workspace-side-portal')).toBeNull();
  });

  it('registers backgroundOnly liveDrafts without opening, then preserves live draft edits across Run Log tab switches', async () => {
    render(
      <WorkspaceSidePortal
        nonprofit={{ id: 'np-1', name: 'Pacific Harbor Community Trust' }}
        user={{ id: 'u-1', name: 'Dishant' }}
        activeTab="donors"
        scene="morning"
      />,
    );

    act(() => {
      openSidePortal({
        backgroundOnly: true,
        liveDraft: {
          id: 'bg-elena',
          kind: 'stewardship_note',
          title: 'Thank-You Note: Elena',
          donorName: 'Elena Morales',
          donorEmail: 'elena@moralesfamily.org',
          subject: 'Thank you Elena',
          initialBody: 'Background pre-generated note.',
          fallbackBody: 'Fallback note.',
          prompt: 'Draft note.',
          citations: ['Gift #101'],
          autoStream: false,
        },
      });
    });

    expect(screen.queryByTestId('workspace-side-portal')).toBeNull();
    expect(screen.getByTestId('side-portal-opener').textContent).toBe('2');

    fireEvent.click(screen.getByTestId('side-portal-opener'));
    fireEvent.click(screen.getByText('Thank-You Note: Elena'));
    expect(screen.getByTestId('side-portal-live-draft-view')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Body'), {
      target: { value: 'Edited personal note for Elena.' },
    });
    fireEvent.click(screen.getByRole('tab', { name: /Run Log/i }));
    expect(screen.getByTestId('side-portal-run-log-view')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Thank-You Note: Elena/i }));
    expect((screen.getByLabelText('Body') as HTMLTextAreaElement).value).toBe(
      'Edited personal note for Elena.',
    );

    await act(async () => {
      openSidePortal({
        liveDraft: {
          id: 'active-marcus',
          kind: 'stewardship_note',
          title: 'Check-In: Marcus Chen',
          donorName: 'Marcus Chen',
          donorEmail: 'marcus@chenfoundation.org',
          subject: 'Checking in',
          fallbackBody: 'Fallback check-in.',
          prompt: 'Draft check-in.',
          citations: ['Gift #204'],
          autoStream: true,
        },
      });
    });

    await waitFor(() => {
      expect((screen.getByLabelText('Body') as HTMLTextAreaElement).value).toBe(
        'Streamed stewardship note from Phil.',
      );
    });
  });
});
