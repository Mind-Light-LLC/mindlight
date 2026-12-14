import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { intelligenceApi } from '../../../api';
import { getSessionUserAuth, getUserAuth } from '@api/domains/auth';
import { usePhilMemory } from './usePhilMemory';

vi.mock('../../../api', () => ({
  intelligenceApi: {
    saveConversation: vi.fn(),
    listConversations: vi.fn(),
    updateConversationTitle: vi.fn(),
  },
}));

vi.mock('@api/domains/auth', () => ({
  getSessionUserAuth: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
  getUserAuth: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } } }),
}));

vi.mock('@lib/monitoring', () => ({ reportPhilOperationalIssue: vi.fn() }));

const thread = [
  { role: 'user', content: 'What grants are due this month?' },
  { role: 'assistant', content: 'Two grants are due.' },
];

describe('usePhilMemory persistMessages', () => {
  beforeEach(() => {
    vi.mocked(intelligenceApi.saveConversation).mockReset();
    vi.mocked(getSessionUserAuth).mockClear();
    vi.mocked(getUserAuth).mockClear();
  });

  it('does not write the last user message as the working summary and resolves user via getSessionUserAuth without getUserAuth', async () => {
    vi.mocked(intelligenceApi.saveConversation).mockResolvedValue({
      data: { id: 'conv-1' },
      error: null,
    } as never);
    const { result } = renderHook(() => usePhilMemory('np-1'));

    await act(async () => {
      await result.current.persistMessages(thread, 'conv-1', null, {});
    });

    expect(getSessionUserAuth).toHaveBeenCalledTimes(1);
    expect(getUserAuth).not.toHaveBeenCalled();
    const payload = vi.mocked(intelligenceApi.saveConversation).mock.calls[0][4] as {
      workingSummary: Record<string, unknown>;
    };
    expect(payload.workingSummary).toEqual({
      lastUserMessage: 'What grants are due this month?',
      lastAssistantMessage: 'Two grants are due.',
      summary: null,
    });
  });

  it('exposes a visible failure after the save fails twice', async () => {
    vi.useFakeTimers();
    try {
      vi.mocked(intelligenceApi.saveConversation).mockResolvedValue({
        data: null,
        error: { message: 'permission denied' },
      } as never);
      const { result } = renderHook(() => usePhilMemory('np-1'));

      await act(async () => {
        const pending = result.current.persistMessages(thread, 'conv-1', null, {});
        await vi.runAllTimersAsync();
        await pending;
      });

      expect(intelligenceApi.saveConversation).toHaveBeenCalledTimes(2);
      expect(result.current.conversationSaveFailure).toEqual({ conversationId: 'conv-1' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('treats a legacy-mirror failure as a visible, retryable save failure', async () => {
    vi.useFakeTimers();
    try {
      // saveConversation now surfaces assistant_conversations mirror errors
      // as { data: null, error } (same shape as a primary write failure), so
      // the save guard can detect and retry this half of the dual-write
      // instead of silently swallowing it.
      vi.mocked(intelligenceApi.saveConversation).mockResolvedValue({
        data: null,
        error: { message: 'failed to mirror conversation to assistant_conversations' },
      } as never);
      const { result } = renderHook(() => usePhilMemory('np-1'));

      await act(async () => {
        const pending = result.current.persistMessages(thread, 'conv-1', null, {});
        await vi.runAllTimersAsync();
        await pending;
      });

      expect(intelligenceApi.saveConversation).toHaveBeenCalledTimes(2);
      expect(result.current.conversationSaveFailure).toEqual({ conversationId: 'conv-1' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('derives a first-action title when persistMessages is called with null title and preserves renamed titles on later turns', async () => {
    vi.mocked(intelligenceApi.saveConversation).mockResolvedValue({
      data: { id: 'conv-meal' },
      error: null,
    } as never);
    vi.mocked(intelligenceApi.updateConversationTitle).mockResolvedValue({
      data: { id: 'conv-meal' },
      error: null,
    } as never);

    const { result } = renderHook(() => usePhilMemory('np-1'));
    const mealThread = [
      {
        role: 'user',
        content: 'Help me import or connect our MealConnect records (Food rescue donations).',
      },
      { role: 'assistant', content: 'MealConnect is not connected yet.' },
    ];

    await act(async () => {
      await result.current.persistMessages(mealThread, 'conv-meal', null, {});
    });

    const firstSaveOpts = vi.mocked(intelligenceApi.saveConversation).mock.calls[0][4] as {
      title: string;
      sessionTitle: string;
    };
    expect(firstSaveOpts.title).toBe('Connect MealConnect records');
    expect(firstSaveOpts.sessionTitle).toBe('Connect MealConnect records');

    await act(async () => {
      await result.current.updateConversationTitle('conv-meal', 'MealConnect Food Rescue Sync');
      await result.current.persistMessages(
        [...mealThread, { role: 'user', content: 'Let us upload a CSV.' }],
        'conv-meal',
        null,
        {},
      );
    });

    const secondSaveOpts = vi.mocked(intelligenceApi.saveConversation).mock.calls[1][4] as {
      title: string;
      sessionTitle: string;
    };
    expect(secondSaveOpts.title).toBe('MealConnect Food Rescue Sync');
    expect(secondSaveOpts.sessionTitle).toBe('MealConnect Food Rescue Sync');
  });

  it('retroactively titles loaded conversation rows that still had New conversation in Postgres', async () => {
    vi.mocked(intelligenceApi.listConversations).mockResolvedValue({
      data: [
        {
          id: 'hist-1',
          session_title: 'New conversation',
          title: 'New conversation',
          updated_at: '2026-12-08T18:00:00Z',
          messages: [
            {
              role: 'user',
              content: 'Help me import or connect our MealConnect records (Food rescue donations).',
            },
            { role: 'assistant', content: 'Choose portal sign-in or CSV upload.' },
          ],
        },
        {
          id: 'hist-2',
          session_title: 'Q3 Board Packet',
          title: 'Q3 Board Packet',
          updated_at: '2026-12-08T17:00:00Z',
          messages: [{ role: 'user', content: 'Draft Q3 board packet' }],
        },
      ],
      error: null,
    } as never);

    const { result } = renderHook(() => usePhilMemory('np-1'));
    let rows: Array<{ id: string; title: string }> = [];
    await act(async () => {
      rows = (await result.current.loadAllConversations()) as Array<{ id: string; title: string }>;
    });

    expect(rows.map((r) => [r.id, r.title])).toEqual([
      ['hist-1', 'Connect MealConnect records'],
      ['hist-2', 'Q3 Board Packet'],
    ]);
  });
});
