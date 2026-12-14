import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

interface MockConversation {
  id: string;
  title: string;
  date: string | null;
}

const state = vi.hoisted(() => ({
  conversations: [] as MockConversation[],
  rows: [] as Array<{ id: string; messages: Array<Record<string, unknown>> }>,
  listFails: false,
}));
const setActiveConversationId = vi.hoisted(() => vi.fn());
const refreshConversations = vi.hoisted(() => vi.fn(async () => undefined));
const listConversations = vi.hoisted(() => vi.fn());

vi.mock('@contexts/PhilConversationsContext', () => ({
  usePhilConversations: () => ({
    conversations: state.conversations,
    activeConversationId: null,
    setActiveConversationId,
    isLoaded: true,
    refreshConversations,
  }),
}));
vi.mock('@api', () => ({ intelligenceApi: { listConversations } }));

import { ChatsWindow, type ChatsWindowProps } from './ChatsWindow';

function renderWindow(props: Partial<ChatsWindowProps> = {}) {
  const onClose = vi.fn();
  const onOpenThread = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={client}>
      <ChatsWindow
        open
        onClose={onClose}
        nonprofitId="np-1"
        userId="u-1"
        onOpenThread={onOpenThread}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onClose, onOpenThread };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-13T12:00:00'));
  state.conversations = [
    { id: 'donors', title: 'First-time donors this month', date: '2026-11-13T10:52:00' },
    { id: 'cash', title: 'Cash on hand for the board', date: '2026-11-12T18:02:00' },
  ];
  state.rows = [
    { id: 'donors', messages: [{ role: 'user', content: 'Who gave for the first time?' }] },
    { id: 'cash', messages: [{ role: 'user', content: 'Cash on hand?', channel: 'imessage' }] },
  ];
  state.listFails = false;
  setActiveConversationId.mockClear();
  refreshConversations.mockClear();
  listConversations.mockReset();
  listConversations.mockImplementation(async () =>
    state.listFails
      ? { data: null, error: new Error('network down') }
      : { data: state.rows, error: null },
  );
});

afterEach(() => {
  vi.useRealTimers();
  resetOverlayRuntime();
});

describe('ChatsWindow', () => {
  it('reads nothing and renders nothing while closed', () => {
    renderWindow({ open: false });
    expect(screen.queryByTestId('chats-window')).toBeNull();
    expect(listConversations).not.toHaveBeenCalled();
  });

  it("reads each thread's turns for its door without reading or badging approvals", async () => {
    renderWindow();
    const cash = await screen.findByRole('button', { name: /Cash on hand for the board/ });
    expect(await within(cash).findByText('Text')).toBeInTheDocument();
    expect(listConversations).toHaveBeenCalledWith('np-1', 'u-1', 'phil');
    const donors = screen.getByRole('button', { name: /First-time donors this month/ });
    expect(within(donors).getByText('Workspace')).toBeInTheDocument();
    expect(within(donors).queryByText(/waiting/)).toBeNull();
  });

  it('opens a picked thread, or a new one from New chat, in Phil', async () => {
    const user = userEvent.setup();
    const { onClose, onOpenThread } = renderWindow();
    await user.click(screen.getByRole('button', { name: /Cash on hand for the board/ }));
    expect(setActiveConversationId).toHaveBeenLastCalledWith('cash');
    await user.click(screen.getByRole('button', { name: 'New chat' }));
    expect(setActiveConversationId).toHaveBeenLastCalledWith(null);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onOpenThread).toHaveBeenCalledTimes(2);
  });

  it('retries both reads after a failed one', async () => {
    const user = userEvent.setup();
    state.conversations = [];
    state.listFails = true;
    renderWindow();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your conversations could not be loaded',
    );
    const calls = listConversations.mock.calls.length;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refreshConversations).toHaveBeenCalled();
    await waitFor(() => expect(listConversations.mock.calls.length).toBeGreaterThan(calls));
  });

  it('reads no turns when nobody is signed in, and keeps the door filters off', () => {
    renderWindow({ userId: null });
    expect(listConversations).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Workspace' })).toBeDisabled();
    expect(screen.getAllByTestId('chats-history-row')).toHaveLength(2);
  });
});
