import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import type { GroupedLibrary } from '@api';

const useFilesLibraryMock = vi.fn();
vi.mock('@features/files', () => ({
  useFilesLibrary: (...args: unknown[]) => useFilesLibraryMock(...args),
}));

import { flattenGroupedLibrary, useSafeFilesLibrary } from './filesLibraryRead';

describe('filesLibraryRead', () => {
  it('flattens discipline folders and unfiled items safely', () => {
    expect(flattenGroupedLibrary(null)).toEqual([]);
    const grouped: GroupedLibrary = {
      disciplines: [
        {
          discipline: 'governance',
          folders: [{ folder: 'Root', items: [{ id: '1', title: 'Bylaws.pdf' } as never] }],
        },
      ],
      unfiled: [{ id: '2', title: 'Notes.txt' } as never],
    };
    expect(flattenGroupedLibrary(grouped).map((i) => i.id)).toEqual(['1', '2']);
  });

  it('delegates useSafeFilesLibrary to useFilesLibrary with fallback org id', () => {
    useFilesLibraryMock.mockReturnValue({
      grouped: null,
      loading: false,
      error: null,
      refresh: vi.fn(),
    });
    renderHook(() => useSafeFilesLibrary(true, undefined));
    expect(useFilesLibraryMock).toHaveBeenCalledWith('', true);
  });
});
