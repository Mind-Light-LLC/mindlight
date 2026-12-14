import { describe, it, expect, vi, beforeEach } from 'vitest';
import { toolkitApi } from './toolkit';

vi.mock('../client', () => ({
  default: {
    list: vi.fn(),
    update: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
    batch: vi.fn(),
    supabase: {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            order: vi.fn(() => Promise.resolve({ data: [] })),
          })),
        })),
      })),
    },
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

describe('toolkitApi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('fetch calls api.list with table and nonprofit_id', async () => {
    api.list.mockResolvedValueOnce({ data: [], error: null });
    await toolkitApi.fetch('nonprofit_strategy', 'np-1');
    expect(api.list).toHaveBeenCalledWith(
      'nonprofit_strategy',
      { nonprofit_id: 'np-1' },
      { orderBy: 'created_at' },
    );
  });

  it('save creates new record when no id', async () => {
    api.create.mockResolvedValueOnce({ data: { id: 'new' }, error: null });
    await toolkitApi.save('nonprofit_board', null, { name: 'Board Member' });
    expect(api.create).toHaveBeenCalledWith('nonprofit_board', { name: 'Board Member' });
  });

  it('save updates existing record when id provided', async () => {
    api.update.mockResolvedValueOnce({ data: {}, error: null });
    await toolkitApi.save('nonprofit_board', 'b1', { name: 'Updated' });
    expect(api.update).toHaveBeenCalledWith('nonprofit_board', 'b1', { name: 'Updated' });
  });

  it('remove calls api.delete', async () => {
    api.delete.mockResolvedValueOnce({ error: null });
    await toolkitApi.remove('nonprofit_board', 'b1');
    expect(api.delete).toHaveBeenCalledWith('nonprofit_board', 'b1');
  });
});
