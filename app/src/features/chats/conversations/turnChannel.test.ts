import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const listConversations = vi.hoisted(() => vi.fn());
vi.mock('@api', () => ({ intelligenceApi: { listConversations } }));

import {
  buildConversationIndex,
  formatClockTime,
  listChannelTurns,
  readConversationDoors,
  readTurnChannel,
  summarizeIphoneProvenance,
  useConversationIndex,
} from './turnChannel';

/**
 * The marker is whatever `channelTurn.ts` writes: `channel` and `timestamp`
 * on each appended message. These fixtures mirror that shape exactly.
 */
const texted = (content: string, timestamp: string, role: 'user' | 'assistant' = 'user') => ({
  role,
  content,
  channel: 'imessage',
  timestamp,
  shouldType: false,
});

describe('readTurnChannel', () => {
  it('reads a known channel off a stored message', () => {
    expect(readTurnChannel(texted('hi', '2026-10-27T16:40:00Z'))).toBe('imessage');
    expect(readTurnChannel({ role: 'user', content: 'x', channel: 'sms' })).toBe('sms');
  });

  it('fails closed on a missing, unknown or malformed marker', () => {
    expect(readTurnChannel({ role: 'user', content: 'typed here' })).toBeNull();
    expect(readTurnChannel({ role: 'user', channel: 'carrier-pigeon' })).toBeNull();
    expect(readTurnChannel({ role: 'user', channel: 7 })).toBeNull();
    expect(readTurnChannel(null)).toBeNull();
    expect(readTurnChannel('imessage')).toBeNull();
  });
});

describe('listChannelTurns', () => {
  it('keeps only marked turns, in order, with their stamps', () => {
    const turns = listChannelTurns([
      { role: 'user', content: 'typed' },
      texted('by text', '2026-10-27T16:40:00Z'),
      texted('reply', '2026-10-27T16:41:00Z', 'assistant'),
      { role: 'user', content: 'x', channel: 'imessage' },
    ]);
    expect(turns).toEqual([
      { role: 'user', channel: 'imessage', at: '2026-10-27T16:40:00Z' },
      { role: 'assistant', channel: 'imessage', at: '2026-10-27T16:41:00Z' },
      { role: 'user', channel: 'imessage', at: null },
    ]);
  });

  it('drops a marked message with no usable role', () => {
    expect(listChannelTurns([{ channel: 'imessage', role: 'system' }])).toEqual([]);
  });
});

describe('summarizeIphoneProvenance', () => {
  const now = new Date('2026-10-27T20:00:00');

  it('counts the person turns sent by text, today and overall, with the latest stamp', () => {
    const summary = summarizeIphoneProvenance(
      [
        texted('yesterday', '2026-10-26T09:00:00'),
        texted('this morning', '2026-10-27T07:41:00'),
        texted('later', '2026-10-27T09:40:00'),
        texted("phil's reply", '2026-10-27T09:41:00', 'assistant'),
        { role: 'user', content: 'typed here' },
      ],
      now,
    );
    expect(summary).toEqual({
      sentByText: 3,
      sentByTextToday: 2,
      lastTextAt: '2026-10-27T09:40:00',
    });
  });

  it('reports nothing for a thread with no markers rather than guessing', () => {
    expect(summarizeIphoneProvenance([{ role: 'user', content: 'x' }], now)).toEqual({
      sentByText: 0,
      sentByTextToday: 0,
      lastTextAt: null,
    });
  });

  it('ignores an unparseable stamp without dropping the count', () => {
    const summary = summarizeIphoneProvenance([texted('odd', 'not-a-date')], now);
    expect(summary.sentByText).toBe(1);
    expect(summary.sentByTextToday).toBe(0);
    expect(summary.lastTextAt).toBeNull();
  });
});

describe('readConversationDoors', () => {
  const typed = { role: 'user', content: 'typed here' };

  it('reads a typed thread as the workspace and a texted one as text', () => {
    expect(readConversationDoors([typed, { role: 'assistant', content: 'ok' }])).toEqual([
      'workspace',
    ]);
    expect(readConversationDoors([texted('hi', '2026-10-27T16:40:00Z')])).toEqual(['text']);
    expect(readConversationDoors([{ role: 'user', content: 'x', channel: 'whatsapp' }])).toEqual([
      'text',
    ]);
  });

  it('names both doors, in a fixed order, when one thread came through both', () => {
    expect(readConversationDoors([texted('by text', '2026-10-27T16:40:00Z'), typed])).toEqual([
      'workspace',
      'text',
    ]);
  });

  it('reads Slack only from a turn that says so', () => {
    expect(
      readConversationDoors([typed, { role: 'user', content: 'x', channel: 'slack' }]),
    ).toEqual(['workspace', 'slack']);
  });

  it('counts the person turns only, and reads an empty thread as opened in the workspace', () => {
    expect(readConversationDoors([texted('reply', '2026-10-27T16:41:00Z', 'assistant')])).toEqual([
      'workspace',
    ]);
    expect(readConversationDoors([])).toEqual(['workspace']);
    expect(readConversationDoors([null, 'text', 7])).toEqual(['workspace']);
  });
});

describe('buildConversationIndex', () => {
  it('keys each thread by id with its doors and its words, lowercased once', () => {
    const index = buildConversationIndex([
      {
        id: 'c1',
        messages: [
          { role: 'user', content: 'Cash on hand for the BOARD' },
          { role: 'assistant', content: 'Harbor Fund holds $12,400.' },
        ],
      },
      { id: 'c2', messages: [texted('Saturday coat count', '2026-10-27T16:40:00Z')] },
    ]);
    expect(index.c1).toEqual({
      doors: ['workspace'],
      text: 'cash on hand for the board\nharbor fund holds $12,400.',
    });
    expect(index.c2).toEqual({ doors: ['text'], text: 'saturday coat count' });
  });

  it('skips rows with no id and reads a row with no turns as empty', () => {
    const index = buildConversationIndex([
      { messages: [] },
      { id: '', messages: [] },
      null,
      { id: 'c3', messages: 'not an array' },
      { id: 'c4', messages: [{ role: 'user', content: { blocks: [] } }] },
    ]);
    expect(Object.keys(index)).toEqual(['c3', 'c4']);
    expect(index.c3).toEqual({ doors: ['workspace'], text: '' });
    expect(index.c4).toEqual({ doors: ['workspace'], text: '' });
  });
});

describe('useConversationIndex', () => {
  function wrapper() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    return ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client }, children);
  }

  beforeEach(() => listConversations.mockReset());

  it('reads the threads this seat can see once, and indexes their doors and words', async () => {
    listConversations.mockResolvedValue({
      data: [{ id: 'c1', messages: [texted('Coat count', '2026-10-27T16:40:00Z')] }],
      error: null,
    });
    const { result } = renderHook(() => useConversationIndex('np-1', 'u-1'), {
      wrapper: wrapper(),
    });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.index).not.toBeNull());
    expect(listConversations).toHaveBeenCalledWith('np-1', 'u-1', 'phil');
    expect(result.current.index?.c1).toEqual({ doors: ['text'], text: 'coat count' });
    expect(result.current.error).toBe(false);
  });

  it('reads nothing without both a nonprofit and a person', () => {
    const { result } = renderHook(() => useConversationIndex('np-1', null), {
      wrapper: wrapper(),
    });
    expect(listConversations).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ index: null, loading: false, error: false });
  });

  it('reports a failed read rather than an empty index, and can read again', async () => {
    listConversations.mockResolvedValueOnce({ data: null, error: new Error('down') });
    const { result } = renderHook(() => useConversationIndex('np-1', 'u-1'), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.index).toBeNull();
    listConversations.mockResolvedValueOnce({ data: [], error: null });
    act(() => result.current.refetch());
    await waitFor(() => expect(result.current.index).toEqual({}));
    expect(result.current.error).toBe(false);
  });
});

describe('formatClockTime', () => {
  it('renders a clock time and nothing for a bad stamp', () => {
    expect(formatClockTime('2026-10-27T09:40:00')).toMatch(/9:40/);
    expect(formatClockTime('nope')).toBe('');
    expect(formatClockTime(null)).toBe('');
  });
});
