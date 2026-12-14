import type { GroupedLibrary, LibraryItem } from '@api';

export function formatLibraryDate(value: string | null): string | null {
  if (!value) return null;
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export const KIND_LABEL: Record<LibraryItem['kind'], string> = {
  program_artifact: 'Artifact',
  chat_upload: 'Chat upload',
  workspace_file: 'File',
};

export function filterLibraryItems(grouped: GroupedLibrary, query: string): GroupedLibrary {
  const needle = query.trim().toLowerCase();
  if (!needle) return grouped;

  const matches = (item: LibraryItem) =>
    item.title.toLowerCase().includes(needle) ||
    (item.folderLabel?.toLowerCase().includes(needle) ?? false);

  const disciplines = grouped.disciplines
    .map((d) => ({
      ...d,
      folders: d.folders
        .map((f) => ({ ...f, items: f.items.filter(matches) }))
        .filter((f) => f.items.length > 0),
    }))
    .filter((d) => d.folders.length > 0);

  return { disciplines, unfiled: grouped.unfiled.filter(matches) };
}
