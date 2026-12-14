import { describe, expect, it } from 'vitest';
import { toWorkspacePage } from './workspacePageRows';

const row = {
  id: 'page-1',
  nonprofit_id: 'org-a',
  workspace_tab: 'programs',
  title: 'Food access',
  position: 2,
  pinned: true,
  created_by: 'user-1',
  archived_at: null,
  created_at: '2026-11-05T07:00:00Z',
  updated_at: '2026-11-05T07:00:00Z',
};

describe('toWorkspacePage', () => {
  it('returns the scoped page fields needed by the workspace', () => {
    expect(toWorkspacePage(row)).toEqual({
      id: 'page-1',
      nonprofitId: 'org-a',
      tab: 'programs',
      title: 'Food access',
      position: 2,
      pinned: true,
      createdBy: 'user-1',
      archivedAt: null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
    expect(
      toWorkspacePage({ ...row, icon_id: ' pantry ', color_id: ' cases ', rail_group: 'more' }),
    ).toMatchObject({
      iconId: 'pantry',
      colorId: 'cases',
      railGroup: 'more',
    });
  });

  it('refuses malformed tenant, tab, title, position, appearance and audit fields', () => {
    for (const bad of [
      { nonprofit_id: null },
      { workspace_tab: 'home' },
      { title: '   ' },
      { position: -1 },
      { position: 1.5 },
      { created_by: 42 },
      { archived_at: false },
      { icon_id: 99 },
      { color_id: false },
      { rail_group: 'sidebar' },
      { created_at: null },
    ]) {
      expect(toWorkspacePage({ ...row, ...bad })).toBeNull();
    }
  });
});
