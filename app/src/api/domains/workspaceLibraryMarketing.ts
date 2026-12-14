import type { Discipline } from '@lib/disciplines';
import { listLibraryItems, type LibraryItem, type LibraryItemsResult } from './workspaceLibrary';

/** Development folder for donor-facing brand assets referenced in export PDFs. */
export const MARKETING_MATERIALS_FOLDER = 'marketing-materials';
export const MARKETING_MATERIALS_DISCIPLINE: Discipline = 'development';

export function filterMarketingMaterials(items: LibraryItem[]): LibraryItem[] {
  return items.filter(
    (item) =>
      item.discipline === MARKETING_MATERIALS_DISCIPLINE &&
      item.folder === MARKETING_MATERIALS_FOLDER,
  );
}

export async function listMarketingMaterials(nonprofitId: string): Promise<LibraryItemsResult> {
  const res = await listLibraryItems(nonprofitId);
  return { data: filterMarketingMaterials(res.data), error: res.error };
}
