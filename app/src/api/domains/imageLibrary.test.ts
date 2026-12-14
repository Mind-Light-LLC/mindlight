import { describe, expect, it, vi, beforeEach } from 'vitest';

const resolveMock = vi.fn();

interface CapturedQuery {
  table?: string;
  columns?: string;
  eq?: [string, string];
  is?: [string, null];
  like?: [string, string];
  order?: [string, { ascending: boolean }];
  limit?: number;
}
const captured: CapturedQuery = {};
let queryResult: { data: unknown; error: { message: string } | null } = { data: [], error: null };

vi.mock('../client', () => ({
  api: {
    supabase: {
      from(table: string) {
        captured.table = table;
        return {
          select(columns: string) {
            captured.columns = columns;
            const chain = {
              eq(c: string, v: string) {
                captured.eq = [c, v];
                return chain;
              },
              is(c: string, v: null) {
                captured.is = [c, v];
                return chain;
              },
              like(c: string, p: string) {
                captured.like = [c, p];
                return chain;
              },
              order(c: string, o: { ascending: boolean }) {
                captured.order = [c, o];
                return chain;
              },
              limit(n: number) {
                captured.limit = n;
                return Promise.resolve(queryResult);
              },
            };
            return chain;
          },
        };
      },
    },
  },
}));

vi.mock('./storage', () => ({
  resolveNonprofitAssetUrls: (...args: unknown[]) => resolveMock(...args),
}));

import { listImageLibrary } from './imageLibrary';

beforeEach(() => {
  resolveMock.mockReset();
  resolveMock.mockImplementation(async (urls: Array<string | null>) => urls);
  queryResult = { data: [], error: null };
});

describe('listImageLibrary', () => {
  it('queries only the org images that still exist, newest first', async () => {
    await listImageLibrary('org-1');
    expect(captured.table).toBe('workspace_files');
    expect(captured.eq).toEqual(['nonprofit_id', 'org-1']);
    expect(captured.is).toEqual(['deleted_at', null]);
    expect(captured.like).toEqual(['mime_type', 'image/%']);
    expect(captured.order).toEqual(['created_at', { ascending: false }]);
  });

  it('marks public-media rows publicly usable and keeps their stored URL', async () => {
    queryResult = {
      data: [
        {
          id: 'a',
          title: 'Gala cover',
          storage_bucket: 'nonprofit-public-media',
          public_url: 'https://cdn/public/a.webp',
          mime_type: 'image/webp',
          created_at: '2026-08-17T00:00:00Z',
        },
        {
          id: 'b',
          title: 'Receipt scan',
          storage_bucket: 'nonprofit-assets',
          public_url: 'https://cdn/private/b.png',
          mime_type: 'image/png',
          created_at: '2026-08-16T00:00:00Z',
        },
      ],
      error: null,
    };
    resolveMock.mockResolvedValue(['https://cdn/public/a.webp', 'https://signed/b.png']);

    const res = await listImageLibrary('org-1');
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(2);
    expect(res.data[0]).toMatchObject({
      publiclyUsable: true,
      storedUrl: 'https://cdn/public/a.webp',
      url: 'https://cdn/public/a.webp',
    });
    // Private-bucket row: display URL is the signed one, stored URL untouched,
    // and it is NOT offered as publicly usable.
    expect(res.data[1]).toMatchObject({
      publiclyUsable: false,
      storedUrl: 'https://cdn/private/b.png',
      url: 'https://signed/b.png',
    });
  });

  it('returns empty without an org and reports read errors', async () => {
    const empty = await listImageLibrary('');
    expect(empty).toEqual({ data: [], error: null });

    queryResult = { data: null, error: { message: 'nope' } };
    const failed = await listImageLibrary('org-1');
    expect(failed.data).toEqual([]);
    expect(failed.error?.message).toBe('nope');
  });
});
