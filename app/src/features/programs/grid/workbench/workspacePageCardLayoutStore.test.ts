import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkspacePageCardLayoutStore } from './workspacePageCardLayoutStore';

describe('createWorkspacePageCardLayoutStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('loads and saves arranged placements against workspaceCardLayoutApi by pageId while keeping local storage warm', async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          arranged: true,
          placements: [
            { id: 'pl-1', key: 'intake', position: 0, colSpan: 2, rowSpan: 2, deletedAt: null },
          ],
          removed: [],
          removedCapped: false,
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          arranged: false,
          placements: [],
          removed: [],
          removedCapped: false,
        },
        error: null,
      });
    const arrange = vi.fn().mockResolvedValue({ data: { written: true }, error: null });

    const store = createWorkspacePageCardLayoutStore({
      nonprofitId: 'np-1',
      pageId: 'page-uuid-1',
      layoutApi: { load, arrange },
    });

    const scope = { orgKey: 'np-1:custom:programs:cases', page: 'programs' as const };
    const loaded = await store.load(scope);
    expect(loaded).toEqual([{ key: 'intake', order: 0, colSpan: 2, rowSpan: 2, removed: false }]);
    expect(load).toHaveBeenCalledWith('np-1', 'programs', 'page-uuid-1');

    await store.save(scope, [
      { key: 'enrolled', order: 0, colSpan: 2, rowSpan: 2, removed: false },
    ]);
    expect(arrange).toHaveBeenCalledWith('np-1', 'programs', 'page-uuid-1', [
      { key: 'enrolled', colSpan: 2, rowSpan: 2 },
    ]);
  });
});
