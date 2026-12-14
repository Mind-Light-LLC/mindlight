import { describe, expect, it, beforeEach, vi } from 'vitest';
import { filterMarketingMaterials, listMarketingMaterials } from './workspaceLibraryMarketing';
import type { LibraryItem } from './workspaceLibrary';

const listMock = vi.fn();

vi.mock('./workspaceLibrary', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./workspaceLibrary')>();
  return {
    ...actual,
    listLibraryItems: (...args: unknown[]) => listMock(...args),
  };
});

const sample = (overrides: Partial<LibraryItem>): LibraryItem => ({
  id: 'workspace_file-1',
  kind: 'workspace_file',
  title: 'Brand one-pager',
  discipline: 'development',
  folder: 'marketing-materials',
  folderLabel: 'Marketing materials',
  createdAt: '2026-06-01',
  url: 'https://files/one.pdf',
  mimeType: 'application/pdf',
  fileSizeBytes: 1000,
  previewable: true,
  ...overrides,
});

beforeEach(() => {
  listMock.mockReset();
});

describe('workspaceLibraryMarketing', () => {
  it('filters marketing materials folder only', () => {
    const items = [
      sample({}),
      sample({ id: 'workspace_file-2', folder: 'donor-relations', title: 'Donor letter' }),
    ];
    expect(filterMarketingMaterials(items)).toHaveLength(1);
    expect(filterMarketingMaterials(items)[0].title).toBe('Brand one-pager');
  });

  it('listMarketingMaterials delegates to listLibraryItems', async () => {
    listMock.mockResolvedValue({
      data: [sample({}), sample({ folder: 'campaigns' })],
      error: null,
    });
    const { data } = await listMarketingMaterials('org');
    expect(listMock).toHaveBeenCalledWith('org');
    expect(data).toHaveLength(1);
  });
});
