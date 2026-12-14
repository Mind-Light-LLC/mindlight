import { describe, expect, it } from 'vitest';
import {
  PHIL_ACTIVE_CONVERSATION_LIMIT,
  computeConversationAttention,
  conversationIdsToArchiveForActiveLimit,
  mergeConversationListWithOptimisticArchive,
  partitionPhilSidebarBuckets,
  sortConversations,
} from './chatSidebarUtils';

const base = (id: string, date: string, pinned: boolean) => ({
  id,
  date,
  pinnedAt: pinned ? date : null,
  archivedAt: null as string | null,
});

describe('Phil active conversation limit', () => {
  it('archives lowest-priority active rows when count exceeds PHIL_ACTIVE_CONVERSATION_LIMIT', () => {
    const rows = [];
    const t0 = '2020-01-01T00:00:00.000Z';
    for (let i = 0; i < PHIL_ACTIVE_CONVERSATION_LIMIT + 1; i += 1) {
      const iso = new Date(new Date(t0).getTime() + i * 60000).toISOString();
      rows.push(base(`c-${i}`, iso, false));
    }
    const ids = conversationIdsToArchiveForActiveLimit(rows);
    expect(ids).toHaveLength(1);
    const sorted = sortConversations(rows.filter((r) => !r.archivedAt));
    expect(ids[0]).toBe(sorted[sorted.length - 1].id);
  });

  it('prefers archiving unpinned over pinned (51st unpinned bumps oldest unpinned)', () => {
    const pinnedOld = base('pinned-old', '2024-01-01T12:00:00.000Z', true);
    const unpinnedRows = Array.from({ length: PHIL_ACTIVE_CONVERSATION_LIMIT }, (_, i) =>
      base(`u-${i}`, `2025-06-01T12:${String(i).padStart(2, '0')}:00.000Z`, false),
    );
    const merged = [pinnedOld, ...unpinnedRows];
    const ids = conversationIdsToArchiveForActiveLimit(merged);
    expect(ids).toContain('u-0');
    expect(ids).not.toContain('pinned-old');
  });

  it('when all are pinned, archives the oldest pinned as last resort', () => {
    const rows = Array.from({ length: PHIL_ACTIVE_CONVERSATION_LIMIT + 1 }, (_, i) =>
      base(`p-${i}`, `2025-01-0${(i % 9) + 1}T12:00:00.000Z`, true),
    );
    const ids = conversationIdsToArchiveForActiveLimit(rows);
    expect(ids.length).toBe(1);
    const sorted = sortConversations(rows);
    expect(ids[0]).toBe(sorted[sorted.length - 1].id);
  });

  it('mergeConversationListWithOptimisticArchive tags overflow with archivedAt (no delete)', () => {
    const rows = [];
    const t0 = '2020-01-01T00:00:00.000Z';
    for (let i = 0; i < PHIL_ACTIVE_CONVERSATION_LIMIT + 2; i += 1) {
      const iso = new Date(new Date(t0).getTime() + i * 60000).toISOString();
      rows.push(base(`x-${i}`, iso, false));
    }
    const { next, archivedIds } = mergeConversationListWithOptimisticArchive(rows);
    expect(archivedIds.length).toBe(2);
    expect(next.every((r) => r.id.startsWith('x-'))).toBe(true);
    expect(next.filter((r) => r.archivedAt).length).toBe(2);
  });
});

describe('partitionPhilSidebarBuckets', () => {
  it('separates pinned, Home, and named folders', () => {
    const rows = [
      {
        id: '1',
        archivedAt: null as string | null,
        pinnedAt: '2024-01-01T00:00:00.000Z',
        workspaceLabel: null,
        date: '2024-01-02T00:00:00.000Z',
      },
      {
        id: '2',
        archivedAt: null,
        pinnedAt: null,
        workspaceLabel: null,
        date: '2024-01-03T00:00:00.000Z',
      },
      {
        id: '3',
        archivedAt: null,
        pinnedAt: null,
        workspaceLabel: 'Work',
        date: '2024-01-04T00:00:00.000Z',
      },
    ];
    const { pinned, recentUnpinned, folderLabels, byFolderLabel } = partitionPhilSidebarBuckets(
      rows,
      ['Empty'],
    );
    expect(pinned.map((r) => r.id)).toEqual(['1']);
    expect(recentUnpinned.map((r) => r.id)).toEqual(['2']);
    expect(folderLabels).toContain('Work');
    expect(folderLabels).toContain('Empty');
    expect(byFolderLabel.get('Work')?.map((r) => r.id)).toEqual(['3']);
    expect(byFolderLabel.get('Empty')).toEqual([]);
  });

  it('orders named folders using extraFolderLabels order (newest-first lists) before orphan alpha', () => {
    const conversationRows = [
      {
        id: 'a',
        archivedAt: null as string | null,
        pinnedAt: null,
        workspaceLabel: 'Zebra',
        date: '2024-01-02T00:00:00.000Z',
      },
    ];
    const { folderLabels } = partitionPhilSidebarBuckets(conversationRows, ['Alpha', 'Beta']);
    expect(folderLabels).toEqual(['Alpha', 'Beta', 'Zebra']);
  });
});

describe('computeConversationAttention', () => {
  const t0 = '2026-01-01T12:00:00.000Z';
  const t1 = '2026-01-01T12:05:00.000Z';

  it('is unread when the latest preview role is assistant and updated_at is newer than last seen', () => {
    expect(
      computeConversationAttention(
        { id: 'a', date: t1, previewLastRole: 'assistant' },
        { a: t0 },
        null,
      ).isUnread,
    ).toBe(true);
  });

  it('is not unread when the thread is active', () => {
    expect(
      computeConversationAttention(
        { id: 'a', date: t1, previewLastRole: 'assistant' },
        { a: t0 },
        'a',
      ).isUnread,
    ).toBe(false);
  });

  it('is not unread when last meaningful message is the user', () => {
    expect(
      computeConversationAttention({ id: 'a', date: t1, previewLastRole: 'user' }, { a: t0 }, null)
        .isUnread,
    ).toBe(false);
  });

  it('is unread for assistant previews even without a prior last-seen entry', () => {
    expect(
      computeConversationAttention({ id: 'new', date: t1, previewLastRole: 'assistant' }, {}, null)
        .isUnread,
    ).toBe(true);
  });
});
