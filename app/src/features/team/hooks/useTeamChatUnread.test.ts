import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import useTeamChatUnread from './useTeamChatUnread';

const mockChannel = {
  on: vi.fn().mockReturnThis(),
  subscribe: vi.fn().mockReturnThis(),
};

vi.mock('@lib/supabaseClient', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
    })),
    channel: vi.fn(() => mockChannel),
    removeChannel: vi.fn(),
  },
}));

describe('useTeamChatUnread', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts at zero unread when ids are missing', () => {
    const { result } = renderHook(() => useTeamChatUnread(undefined, undefined));
    expect(result.current.totalUnread).toBe(0);
  });

  it('exposes unreadCounts and totalUnread', () => {
    const { result } = renderHook(() => useTeamChatUnread('np-1', 'user-1'));
    expect(result.current).toHaveProperty('unreadCounts');
    expect(result.current).toHaveProperty('totalUnread');
  });
});
