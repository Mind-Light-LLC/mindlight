import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import {
  countAnsweredSnapshotEntries,
  mergeCanonicalSectionSnapshot,
  useCanonicalSectionSnapshot,
} from './useCanonicalSectionSnapshot';

const mockListSections = vi.fn();

vi.mock('@api', () => ({
  grantsApi: {
    listSections: (id: string) => mockListSections(id),
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockListSections.mockResolvedValue({ data: [], error: null });
});

describe('useCanonicalSectionSnapshot', () => {
  it('loads non-empty canonical section drafts ordered by order_index and ignores blank rows', async () => {
    mockListSections.mockResolvedValue({
      data: [
        { id: 'sec-2', order_index: 2, draft_content: 'Budget narrative details.' },
        { id: 'sec-blank', order_index: 1, draft_content: '   ' },
        { id: 'sec-1', order_index: 0, draft_content: 'Community need overview.' },
      ],
      error: null,
    });

    const { result } = renderHook(() => useCanonicalSectionSnapshot('app-1'));
    await waitFor(() =>
      expect(Object.keys(result.current.sectionDrafts)).toEqual(['sec-1', 'sec-2']),
    );
    expect(result.current.sectionDrafts['sec-1']).toEqual({
      content: 'Community need overview.',
      word_count: 3,
    });
    expect(result.current.sectionDrafts['sec-2']).toEqual({
      content: 'Budget narrative details.',
      word_count: 3,
    });
  });

  it('merges section drafts without overwriting non-empty caller answers and counts answered fields', () => {
    const merged = mergeCanonicalSectionSnapshot(
      {
        q1: 'Existing legacy answer',
        'sec-1': { content: '', word_count: 0 },
      },
      {
        'sec-1': { content: 'Canonical draft text', word_count: 3 },
        'sec-2': { content: 'Evaluation plan', word_count: 2 },
      },
    );

    expect(merged).toEqual({
      q1: 'Existing legacy answer',
      'sec-1': { content: 'Canonical draft text', word_count: 3 },
      'sec-2': { content: 'Evaluation plan', word_count: 2 },
    });
    expect(countAnsweredSnapshotEntries(merged)).toBe(3);
    expect(countAnsweredSnapshotEntries({ empty: { content: '   ', word_count: 0 } })).toBe(0);
  });
});
