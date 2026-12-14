import type { LibraryItem } from '@api';

export async function downloadLibraryFile(item: LibraryItem): Promise<void> {
  if (!item.url) return;
  const response = await fetch(item.url);
  if (!response.ok) throw new Error('Download failed.');
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = item.title;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
