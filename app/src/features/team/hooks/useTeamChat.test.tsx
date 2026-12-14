import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import useTeamChat from './useTeamChat';
import { supabase } from '@lib/supabaseClient';
import { encryptMessage, decryptMessages, decryptMessage } from '@lib/chatCrypto';

vi.mock('@lib/supabaseClient', () => ({
  supabase: {
    rpc: vi.fn(),
    from: vi.fn(),
    channel: vi.fn(),
    removeChannel: vi.fn(),
  },
}));

vi.mock('@lib/chatCrypto', () => ({
  encryptMessage: vi.fn((msg) => Promise.resolve(`enc-${msg}`)),
  decryptMessages: vi.fn((msgs) =>
    Promise.resolve(msgs.map((m) => ({ ...m, content: `dec-${m.content}` }))),
  ),
  decryptMessage: vi.fn((msg) => Promise.resolve(`dec-${msg}`)),
}));

vi.mock('./useTeamChatPhilReply', () => ({
  dispatchPhilTeamChatReply: vi.fn(),
}));

// Setup localStorage mock
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  clear: vi.fn(),
};
Object.defineProperty(window, 'localStorage', { value: localStorageMock });

function createQB() {
  let currentResult: { data: unknown; error: unknown } = { data: [], error: null };
  const qb = {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    single: vi.fn(),
    then: vi.fn().mockImplementation((resolve: (v: unknown) => unknown) => resolve(currentResult)),
    mockResult(res: { data: unknown; error: unknown }) {
      currentResult = res;
    },
  };
  (
    ['select', 'insert', 'update', 'delete', 'eq', 'in', 'order', 'limit', 'single'] as const
  ).forEach((method) => {
    qb[method].mockReturnValue(qb);
  });
  return qb;
}

describe('useTeamChat', () => {
  let qbChannels: ReturnType<typeof createQB>;
  let qbMessages: ReturnType<typeof createQB>;
  let qbUnread: ReturnType<typeof createQB>;

  const mockSupabase = () => supabase as unknown as { from: Mock; rpc: Mock; channel: Mock };

  beforeEach(() => {
    vi.clearAllMocks();

    qbChannels = createQB();
    qbMessages = createQB();
    qbUnread = createQB();

    const sb = mockSupabase();
    sb.from.mockImplementation((table: string) => {
      if (table === 'team_channels') return qbChannels;
      if (table === 'team_messages') return qbMessages;
      if (table === 'chat_notifications') return qbUnread;
      if (table === 'profiles') return qbUnread; // safe array fallback
      return createQB(); // always return fresh safe builder as fallback
    });

    sb.rpc.mockResolvedValue({ data: null, error: null });

    // Mock channel subscription
    const mockSubscribe = vi.fn().mockReturnThis();
    const mockOn = vi.fn().mockReturnThis();
    sb.channel.mockReturnValue({ on: mockOn, subscribe: mockSubscribe });

    // Setup default queries that fire on mount
    qbChannels.mockResult({ data: [{ id: 'ch-1', name: 'general' }], error: null });
    qbUnread.mockResult({ data: [], error: null });
    qbMessages.mockResult({ data: [], error: null });
  });

  it('loads default channels on mount', async () => {
    const { result } = renderHook(() => useTeamChat('np-1', 'user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.channels.length).toBe(1);
  });

  it('loads messages when active channel is set', async () => {
    qbMessages.mockResult({
      data: [{ id: 'm-1', user_id: 'user-2', content: 'hello' }],
      error: null,
    });

    const { result } = renderHook(() => useTeamChat('np-1', 'user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    await waitFor(() => expect(result.current.messages.length).toBe(1));

    expect(result.current.messages[0].content).toBe('dec-hello');
  });

  it('sendMessage encrypts and inserts', async () => {
    const { result } = renderHook(() => useTeamChat('np-1', 'user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    qbMessages.mockResult({ data: { id: 'm-new' }, error: null });

    await result.current.sendMessage('hello world');

    expect(qbMessages.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        content: 'enc-hello world',
        user_id: 'user-1',
        channel_id: 'ch-1',
      }),
    );
  });

  it('createChannel hits DB and updates state', async () => {
    const { result } = renderHook(() => useTeamChat('np-1', 'user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    qbChannels.mockResult({ data: { id: 'ch-new', name: 'new-channel' }, error: null });

    let newChannel;
    await act(async () => {
      newChannel = await result.current.createChannel('New Channel');
    });

    expect(qbChannels.insert).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'new-channel' }),
    );
    expect(newChannel.id).toBe('ch-new');
    expect(result.current.activeChannelId).toBe('ch-new');
  });

  it('selectChannel sets active channel and localStorage', async () => {
    const { result } = renderHook(() => useTeamChat('np-1', 'user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      result.current.selectChannel('ch-2');
    });
    expect(result.current.activeChannelId).toBe('ch-2');
    expect(localStorageMock.setItem).toHaveBeenCalledWith('mindlight_chat_channel_np-1', 'ch-2');
  });

  it('openDirectMessage calls RPC', async () => {
    mockSupabase().rpc.mockImplementation(async (method: string) => {
      if (method === 'get_or_create_dm_channel') return { data: 'ch-dm', error: null };
      return { data: null, error: null };
    });

    const { result } = renderHook(() => useTeamChat('np-1', 'user-1'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    qbChannels.mockResult({
      data: [
        { id: 'ch-1', name: 'general' },
        { id: 'ch-dm', name: 'dm' },
      ],
      error: null,
    });

    let dmChannel;
    await act(async () => {
      dmChannel = await result.current.openDirectMessage('user-2');
    });

    expect(mockSupabase().rpc).toHaveBeenCalledWith('get_or_create_dm_channel', {
      p_nonprofit_id: 'np-1',
      p_user_a: 'user-1',
      p_user_b: 'user-2',
    });
    expect(dmChannel).toBe('ch-dm');
  });
});
