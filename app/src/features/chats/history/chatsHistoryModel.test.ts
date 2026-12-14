import { describe, expect, it, vi } from 'vitest';
import type { ConversationIndexEntry } from '../conversations/turnChannel';
import {
  buildHistoryRows,
  conversationCountLabel,
  doorFilters,
  emptyHistoryStatus,
  filterHistoryRows,
  formatHistoryTime,
  groupHistoryRows,
  readChatsConversation,
  type ChatsConversation,
  type ChatsHistoryRow,
} from './chatsHistoryModel';

/** Stamps are local (no zone), so every case reads the same in any timezone. */
const NOW = new Date('2026-11-13T12:00:00');

function conversation(
  id: string,
  updatedAt: string | null,
  extra: Partial<ChatsConversation> = {},
) {
  return {
    id,
    title: `Thread ${id}`,
    updatedAt,
    preview: '',
    workspaceLabel: null,
    archived: false,
    ownerUserId: null,
    ...extra,
  } satisfies ChatsConversation;
}

function row(id: string, extra: Partial<ChatsHistoryRow> = {}): ChatsHistoryRow {
  return { ...conversation(id, '2026-11-13T09:00:00'), doors: ['workspace'], ...extra };
}

describe('readChatsConversation', () => {
  it('reads the shared list shape, with the placeholder title for an untitled thread', () => {
    expect(
      readChatsConversation({
        id: 'c1',
        title: '  Winter grant matches ',
        date: '2026-11-13T08:15:00Z',
        preview: 'Three funders fit',
        workspaceLabel: 'Grants',
        archivedAt: null,
      }),
    ).toEqual({
      id: 'c1',
      title: 'Winter grant matches',
      updatedAt: '2026-11-13T08:15:00Z',
      preview: 'Three funders fit',
      workspaceLabel: 'Grants',
      archived: false,
      ownerUserId: null,
    });
    expect(readChatsConversation({ id: 'c2', title: '', archivedAt: '2026-11-01' })).toMatchObject({
      title: 'New conversation',
      updatedAt: null,
      archived: true,
    });
  });

  it('skips an entry with no id rather than inventing one', () => {
    expect(readChatsConversation({ title: 'orphan' })).toBeNull();
    expect(readChatsConversation(null)).toBeNull();
    expect(readChatsConversation('c1')).toBeNull();
  });
});

describe('buildHistoryRows', () => {
  it('sorts newest first, sinks undated threads, and joins doors without approval counts', () => {
    const index: Record<string, ConversationIndexEntry> = {
      new: { doors: ['text'], text: '' },
    };
    const rows = buildHistoryRows(
      [
        conversation('old', '2026-11-01T09:00:00'),
        conversation('undated', null),
        conversation('new', '2026-11-13T10:52:00'),
      ],
      index,
    );
    expect(rows.map((r) => r.id)).toEqual(['new', 'old', 'undated']);
    expect(rows[0]).toMatchObject({ doors: ['text'] });
    // A thread the index has not read has no doors yet; it is not guessed.
    expect(rows[1]).toMatchObject({ doors: null });
  });
});

describe('filterHistoryRows', () => {
  const rows = [
    row('typed', { title: 'Board packet outline', doors: ['workspace'] }),
    row('texted', { title: 'Cash on hand', doors: ['text'], preview: 'For the board' }),
    row('both', { title: 'Volunteer hours', doors: ['workspace', 'text'] }),
    row('unread', { title: 'Not indexed yet', doors: null }),
    row('gone', { title: 'Old appeal', archived: true }),
  ];

  it('keeps the active view and the archived view apart', () => {
    const active = filterHistoryRows(rows, { view: 'active', door: 'all', query: '' }, null);
    expect(active.map((r) => r.id)).toEqual(['typed', 'texted', 'both', 'unread']);
    const archived = filterHistoryRows(rows, { view: 'archived', door: 'all', query: '' }, null);
    expect(archived.map((r) => r.id)).toEqual(['gone']);
  });

  it('filters by door, and leaves out a thread whose doors are not known', () => {
    const texted = filterHistoryRows(rows, { view: 'active', door: 'text', query: '' }, null);
    expect(texted.map((r) => r.id)).toEqual(['texted', 'both']);
  });

  it('matches every word across title, preview, folder and the indexed turns', () => {
    const index: Record<string, ConversationIndexEntry> = {
      typed: { doors: ['workspace'], text: 'harbor fund wants the outcomes by friday' },
    };
    const byTurns = filterHistoryRows(
      rows,
      { view: 'active', door: 'all', query: 'Harbor  Friday' },
      index,
    );
    expect(byTurns.map((r) => r.id)).toEqual(['typed']);
    const byPreview = filterHistoryRows(
      rows,
      { view: 'active', door: 'all', query: 'board' },
      index,
    );
    expect(byPreview.map((r) => r.id)).toEqual(['typed', 'texted']);
    const none = filterHistoryRows(
      rows,
      { view: 'active', door: 'all', query: 'board zebra' },
      index,
    );
    expect(none).toEqual([]);
  });
});

describe('doorFilters', () => {
  it('offers All, Workspace and Text, and Slack only once a thread came through it', () => {
    expect(doorFilters([row('a')])).toEqual(['all', 'workspace', 'text']);
    expect(doorFilters([row('a'), row('b', { doors: ['slack'] })])).toEqual([
      'all',
      'workspace',
      'text',
      'slack',
    ]);
  });
});

describe('groupHistoryRows', () => {
  it('groups by Today, Yesterday, Earlier this month, then by month, in row order', () => {
    const rows = buildHistoryRows(
      [
        conversation('today', '2026-11-13T10:52:00'),
        conversation('yesterday', '2026-11-12T18:02:00'),
        conversation('month', '2026-11-06T09:00:00'),
        conversation('october', '2026-10-20T09:00:00'),
        conversation('last-year', '2025-11-20T09:00:00'),
        conversation('undated', null),
      ],
      null,
    );
    const groups = groupHistoryRows(rows, NOW);
    expect(groups.map((g) => [g.label, g.rows.map((r) => r.id)])).toEqual([
      ['Today', ['today']],
      ['Yesterday', ['yesterday']],
      ['Earlier this month', ['month']],
      ['October', ['october']],
      ['November 2025', ['last-year']],
      ['Earlier', ['undated']],
    ]);
  });

  it('calls the last day of the previous month Yesterday, not by its month', () => {
    const groups = groupHistoryRows(
      [row('eve', { updatedAt: '2026-10-31T20:00:00' })],
      new Date('2026-11-01T09:00:00'),
    );
    expect(groups.map((g) => g.label)).toEqual(['Yesterday']);
  });

  it('defaults to the current time', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    try {
      expect(groupHistoryRows([row('now', { updatedAt: '2026-11-13T08:00:00' })])[0].label).toBe(
        'Today',
      );
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('formatHistoryTime', () => {
  it('shows a clock time for today and yesterday, a date before, the year when it differs', () => {
    expect(formatHistoryTime('2026-11-13T10:52:00', NOW)).toMatch(/10:52\sAM/);
    expect(formatHistoryTime('2026-11-12T18:02:00', NOW)).toMatch(/6:02\sPM/);
    expect(formatHistoryTime('2026-11-06T09:00:00', NOW)).toBe('Nov 6');
    expect(formatHistoryTime('2025-11-06T09:00:00', NOW)).toBe('Nov 6, 2025');
  });

  it('shows nothing for a missing or unreadable stamp', () => {
    expect(formatHistoryTime(null, NOW)).toBe('');
    expect(formatHistoryTime('not-a-date', NOW)).toBe('');
  });
});

describe('labels', () => {
  it('counts in words, singular and plural', () => {
    expect(conversationCountLabel(1)).toBe('1 conversation');
    expect(conversationCountLabel(28)).toBe('28 conversations');
  });
});

describe('emptyHistoryStatus', () => {
  const actions = { clearSearch: vi.fn(), showAll: vi.fn(), newChat: vi.fn() };

  it('says why nothing is listed and offers the one action that changes it', () => {
    const search = emptyHistoryStatus({ view: 'active', door: 'text', query: ' zebra ' }, actions);
    expect(search).toMatchObject({ title: 'No conversations match your search' });
    if (search.kind === 'empty') search.action?.onClick();
    expect(actions.clearSearch).toHaveBeenCalled();

    expect(emptyHistoryStatus({ view: 'archived', door: 'all', query: '' }, actions)).toEqual({
      kind: 'empty',
      title: 'No archived conversations',
      description: 'Conversations you archive will show here.',
    });

    const text = emptyHistoryStatus({ view: 'active', door: 'text', query: '' }, actions);
    expect(text).toMatchObject({ title: 'No conversations came through Text yet' });
    if (text.kind === 'empty') text.action?.onClick();
    expect(actions.showAll).toHaveBeenCalled();

    const none = emptyHistoryStatus({ view: 'active', door: 'all', query: '' }, actions);
    expect(none).toMatchObject({ title: 'No conversations yet' });
    if (none.kind === 'empty') none.action?.onClick();
    expect(actions.newChat).toHaveBeenCalled();
  });
});
