/**
 * Thin wrapper around `@features/files` library reads for Memory evidence cards.
 */
import type { GroupedLibrary, LibraryItem } from '@api';
import { useFilesLibrary } from '@features/files';

export interface SafeFilesLibraryState {
  grouped: GroupedLibrary | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useSafeFilesLibrary(isOpen: boolean, nonprofitId?: string): SafeFilesLibraryState {
  return useFilesLibrary(nonprofitId ?? '', isOpen);
}

export function flattenGroupedLibrary(grouped: GroupedLibrary | null): LibraryItem[] {
  if (!grouped) return [];
  return [
    ...grouped.disciplines.flatMap((d) => d.folders.flatMap((f) => f.items)),
    ...grouped.unfiled,
  ];
}
