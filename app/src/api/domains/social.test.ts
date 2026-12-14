import { describe, it, expect, vi, beforeEach } from 'vitest';
import socialApi from './social';

vi.mock('@api/client', () => ({
  default: {
    get: vi.fn(),
    update: vi.fn(),
    query: vi.fn(),
    list: vi.fn(),
    upsert: vi.fn(),
    create: vi.fn(),
    delete: vi.fn(),
    supabase: { from: vi.fn() },
  },
}));

import originalApi from '@api/client';
const api = originalApi as any;

/** A chainable PostgREST builder double; each step records its arguments. */
function builder() {
  const b: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const step of ['upsert', 'update', 'eq', 'select']) b[step] = vi.fn(() => b);
  b.single = vi.fn().mockResolvedValue({ data: { id: 'conn-1' }, error: null });
  return b;
}

/** The token columns the browser may no longer read (DB-02). */
const TOKEN_COLUMN = /access_token|refresh_token|token_expires_at/;

describe('socialApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Connections', () => {
    it('getConnections calls list with correct order', async () => {
      await socialApi.getConnections('np-1');
      expect(api.list).toHaveBeenCalledWith(
        'social_connections',
        { nonprofit_id: 'np-1' },
        expect.objectContaining({ orderBy: 'platform', ascending: true }),
      );
      const { select } = api.list.mock.calls[0][2];
      expect(select).toContain('platform_username');
      expect(select).not.toMatch(TOKEN_COLUMN);
    });

    it('upsertConnection calls upsert with correct conflict constraint', async () => {
      const data = { nonprofit_id: 'np-1', platform: 'twitter' };
      const b = builder();
      api.supabase.from.mockReturnValue(b);
      await socialApi.upsertConnection(data);
      expect(api.supabase.from).toHaveBeenCalledWith('social_connections');
      expect(b.upsert).toHaveBeenCalledWith(
        data,
        expect.objectContaining({ onConflict: 'nonprofit_id,platform' }),
      );
      expect(b.select.mock.calls[0][0]).not.toMatch(TOKEN_COLUMN);
    });

    it('saveHandle calls upsert when handle is provided', async () => {
      const b = builder();
      api.supabase.from.mockReturnValue(b);
      await socialApi.saveHandle('np-1', 'instagram', 'test_handle', 'u-1');
      expect(b.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          nonprofit_id: 'np-1',
          platform_username: 'test_handle',
          connection_status: 'connected',
        }),
        expect.objectContaining({ onConflict: 'nonprofit_id,platform' }),
      );
    });

    it('saveHandle calls query.delete when handle is empty', async () => {
      const mockDelete = vi.fn().mockReturnThis();
      const mockEq1 = vi.fn().mockReturnThis();
      const mockEq2 = vi.fn().mockReturnThis();

      api.query.mockImplementation((table, builder) => {
        const q = { delete: mockDelete, eq: mockEq1 };
        mockEq1.mockReturnValue({ eq: mockEq2 });
        return builder(q);
      });

      await socialApi.saveHandle('np-1', 'instagram', '', 'u-1');

      expect(api.query).toHaveBeenCalledWith('social_connections', expect.any(Function));
      expect(mockDelete).toHaveBeenCalled();
      expect(mockEq1).toHaveBeenCalledWith('nonprofit_id', 'np-1');
      expect(mockEq2).toHaveBeenCalledWith('platform', 'instagram');
    });

    it('disconnect updates status and clears tokens', async () => {
      api.list.mockResolvedValue({ data: [{ id: 'conn-1' }] });
      const b = builder();
      api.supabase.from.mockReturnValue(b);
      await socialApi.disconnect('np-1', 'facebook');

      expect(b.update).toHaveBeenCalledWith({
        is_active: false,
        connection_status: 'revoked',
        access_token: null,
        refresh_token: null,
      });
      expect(b.eq).toHaveBeenCalledWith('id', 'conn-1');
      expect(b.select.mock.calls[0][0]).not.toMatch(TOKEN_COLUMN);
    });

    it('getConnectionCount returns length of active connections', async () => {
      api.list.mockResolvedValue({ data: [{}, {}] });
      const count = await socialApi.getConnectionCount('np-1');
      expect(count).toBe(2);
      expect(api.list).toHaveBeenCalledWith(
        'social_connections',
        { nonprofit_id: 'np-1', is_active: true },
        { select: 'id' },
      );
    });
  });

  describe('Post Drafts', () => {
    it('getDrafts applies status filter if provided', async () => {
      await socialApi.getDrafts('np-1', 'approved');
      expect(api.list).toHaveBeenCalledWith(
        'social_post_drafts',
        { nonprofit_id: 'np-1', status: 'approved' },
        expect.any(Object),
      );
    });

    it('createDrafts creates multiple drafts sequentially', async () => {
      const drafts = [{ content: '1' }, { content: '2' }];
      await socialApi.createDrafts(drafts);
      expect(api.create).toHaveBeenCalledTimes(2);
      expect(api.create).toHaveBeenCalledWith('social_post_drafts', drafts[0]);
      expect(api.create).toHaveBeenCalledWith('social_post_drafts', drafts[1]);
    });

    it('scheduleDraft updates status and time', async () => {
      const date = '2026-04-01T10:00:00Z';
      await socialApi.scheduleDraft('d-1', date);
      expect(api.update).toHaveBeenCalledWith('social_post_drafts', 'd-1', {
        status: 'scheduled',
        scheduled_for: date,
      });
    });

    it('markPosted updates status and timestamp', async () => {
      await socialApi.markPosted('d-1', 'post-123', { success: true });
      expect(api.update).toHaveBeenCalledWith(
        'social_post_drafts',
        'd-1',
        expect.objectContaining({
          status: 'posted',
          posted_at: expect.any(String),
          platform_post_id: 'post-123',
          platform_response: { success: true },
        }),
      );
    });
  });
});
