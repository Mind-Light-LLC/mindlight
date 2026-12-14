import { describe, it, expect, vi, beforeEach } from 'vitest';
import { publicMapApi } from './publicMap';

vi.mock('../client', () => ({
  default: {
    query: vi.fn(),
  },
}));

import api from '../client';

const apiMock = api as { query: ReturnType<typeof vi.fn> };

describe('publicMapApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('listItems reads public_map_items with published rows only', async () => {
    const builder = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
    };
    apiMock.query.mockImplementation((_table: string, fn: (q: typeof builder) => unknown) => {
      fn(builder);
      return Promise.resolve({ data: [], error: null, count: 0 });
    });

    await publicMapApi.listItems({ itemTypes: ['event', 'campaign'] });

    expect(apiMock.query).toHaveBeenCalledWith('public_map_items', expect.any(Function));
    expect(builder.eq).toHaveBeenCalledWith('is_published', true);
    expect(builder.in).toHaveBeenCalledWith('item_type', ['event', 'campaign']);
    expect(builder.limit).toHaveBeenCalledWith(2000);
  });

  it('listItems selects projection columns ONLY — no nonprofits embed, ever', async () => {
    // The DECIDED tiered contract: T0 presence + T1 glance come from ONE thin
    // public_map_items row (~0.6KB). The previous select joined 24 columns of
    // public.nonprofits (plus trust signals) onto every row, which re-widened
    // the feed this projection exists to narrow. If someone reintroduces an
    // embed, this is where it surfaces.
    const builder = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
    };
    apiMock.query.mockImplementation((_table: string, fn: (q: typeof builder) => unknown) => {
      fn(builder);
      return Promise.resolve({ data: [], error: null, count: 0 });
    });

    await publicMapApi.listItems();

    const selected = builder.select.mock.calls[0][0] as string;
    expect(selected).not.toContain('nonprofits');
    expect(selected).not.toContain('(');
    expect(selected.split(',').map((c) => c.trim())).toEqual([
      'id',
      'nonprofit_id',
      'item_type',
      'source_id',
      'latitude',
      'longitude',
      'title',
      'summary',
      'sort_priority',
      'metadata',
      'last_activity_at',
    ]);
  });
});
