import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@api', () => ({
  grantsApi: {
    scaffoldWorkspace: vi.fn(),
  },
}));

import { grantsApi } from '@api';
import { DEFAULT_GRANT_SECTIONS, ensureDefaultGrantSections } from './ensureDefaultGrantSections';

describe('ensureDefaultGrantSections', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns false immediately when applicationId or nonprofitId is missing', async () => {
    expect(await ensureDefaultGrantSections('', 'np-1')).toBe(false);
    expect(await ensureDefaultGrantSections('app-1', '')).toBe(false);
    expect(grantsApi.scaffoldWorkspace).not.toHaveBeenCalled();
  });

  it('scaffolds the 4 standard grant sections and reports whether rows were created', async () => {
    vi.mocked(grantsApi.scaffoldWorkspace).mockResolvedValueOnce({
      sectionIds: ['s1', 's2', 's3', 's4'],
      milestoneIds: [],
    });

    const created = await ensureDefaultGrantSections('app-1', 'np-1');
    expect(created).toBe(true);
    expect(DEFAULT_GRANT_SECTIONS).toHaveLength(4);
    expect(DEFAULT_GRANT_SECTIONS.map((s) => s.kind)).toEqual([
      'narrative',
      'narrative',
      'data_table',
      'narrative',
    ]);
    expect(grantsApi.scaffoldWorkspace).toHaveBeenCalledWith({
      applicationId: 'app-1',
      nonprofitId: 'np-1',
      sections: DEFAULT_GRANT_SECTIONS.map((s) => ({ ...s })),
      milestones: [],
    });

    vi.mocked(grantsApi.scaffoldWorkspace).mockResolvedValueOnce({
      sectionIds: [],
      milestoneIds: [],
    });
    expect(await ensureDefaultGrantSections('app-1', 'np-1')).toBe(false);
  });
});
