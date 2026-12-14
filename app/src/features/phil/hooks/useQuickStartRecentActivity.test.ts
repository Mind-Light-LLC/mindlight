import { describe, expect, it } from 'vitest';
import { __testing } from './useQuickStartRecentActivity';

const { normalizeConversations, normalizeWorkItems } = __testing;

describe('useQuickStartRecentActivity normalizers', () => {
  it('normalizes conversation rows and orders by updated_at desc', () => {
    const rows = [
      { id: 'a', title: 'Old', updated_at: '2026-04-01T00:00:00Z' },
      { id: 'b', title: 'New', updated_at: '2026-05-01T00:00:00Z' },
      { id: 'c', title: '   ', updated_at: '2026-05-15T00:00:00Z' },
    ];
    const out = normalizeConversations(rows);
    expect(out.map((row) => row.id)).toEqual(['c', 'b', 'a']);
    expect(out.find((row) => row.id === 'c')?.title).toBeNull();
  });

  it('drops conversation rows missing id or updated_at', () => {
    const out = normalizeConversations([
      { id: 'a', updated_at: '2026-05-01T00:00:00Z' },
      { id: null, updated_at: '2026-05-01T00:00:00Z' },
      { id: 'b', updated_at: null },
    ]);
    expect(out.map((row) => row.id)).toEqual(['a']);
  });

  it('caps conversations at five entries', () => {
    const rows = Array.from({ length: 12 }, (_, idx) => ({
      id: `c-${idx}`,
      title: `c-${idx}`,
      updated_at: `2026-05-${String(idx + 1).padStart(2, '0')}T00:00:00Z`,
    }));
    const out = normalizeConversations(rows);
    expect(out).toHaveLength(5);
    expect(out[0].id).toBe('c-11');
  });

  it('normalizes work items and supports camelCase updatedAt fallback', () => {
    const rows = [
      { id: 'w1', title: 'LOI draft', updated_at: '2026-05-10T00:00:00Z' },
      { id: 'w2', title: 'Annual report', updatedAt: '2026-05-15T00:00:00Z' },
    ];
    const out = normalizeWorkItems(rows);
    expect(out.map((row) => row.id)).toEqual(['w2', 'w1']);
  });

  it('returns an empty array when input is not an array', () => {
    expect(normalizeConversations(null)).toEqual([]);
    expect(normalizeWorkItems({ foo: 'bar' })).toEqual([]);
  });
});
