/**
 * The Finder read model: pure grouping and labelling for the files browser.
 *
 * Three ways into the same set, because a nonprofit looks for a document three
 * ways: by the kind of work it belongs to, by what sort of file it is, and by
 * when it arrived. Discipline is the default because it is the only one that
 * says something about the work rather than the artifact.
 *
 * Pure. No I/O, no React, no `any`.
 */

import type { LibraryItem } from '@api';
import { DISCIPLINE_ACCENT, DISCIPLINE_LABEL, DISCIPLINES } from '@lib/disciplines';

export type GroupBy = 'discipline' | 'kind' | 'date';

export const GROUP_BY_OPTIONS: ReadonlyArray<{ id: GroupBy; label: string }> = [
  { id: 'discipline', label: 'Discipline' },
  { id: 'kind', label: 'File type' },
  { id: 'date', label: 'Date saved' },
];

/** Grey, not a colour: unfiled has not earned a discipline. */
export const UNFILED_ACCENT = 'var(--ml-color-text-muted, #6b6a64)';
export const UNFILED_LABEL = 'Unfiled';

/** The accent a row carries. Unfiled is deliberately colourless. */
export function accentFor(item: LibraryItem): string {
  return item.discipline ? DISCIPLINE_ACCENT[item.discipline] : UNFILED_ACCENT;
}

/** The discipline name a row shows, or the honest fallback. */
export function disciplineLabelFor(item: LibraryItem): string {
  return item.discipline ? DISCIPLINE_LABEL[item.discipline] : UNFILED_LABEL;
}

/** A coarse file-type label from the mime, for the type grouping and the chip. */
export function kindLabelFor(item: LibraryItem): string {
  const mime = item.mimeType ?? '';
  // A program artifact is a document Phil wrote into the workspace, not an
  // uploaded object, so it carries no mime. Saying "Unknown" about a document
  // we generated ourselves reads as a defect; name it for what it is.
  if (!mime && item.kind === 'program_artifact') return 'Draft';
  if (mime.startsWith('image/')) return 'Image';
  if (mime === 'application/pdf') return 'PDF';
  if (mime.includes('spreadsheet') || mime.includes('excel') || mime === 'text/csv') {
    return 'Spreadsheet';
  }
  if (mime.includes('word') || mime.includes('document')) return 'Document';
  if (mime.startsWith('video/')) return 'Video';
  if (mime.startsWith('audio/')) return 'Audio';
  if (mime.startsWith('text/')) return 'Text';
  return mime ? 'File' : 'Unknown';
}

/**
 * Coarse recency buckets. Deliberately coarse: a nonprofit remembers "some time
 * last month", not a date, and a bucket per day would make the list unreadable.
 */
export function dateBucketFor(item: LibraryItem, now: Date): string {
  if (!item.createdAt) return 'No date';
  const then = new Date(item.createdAt);
  if (Number.isNaN(then.getTime())) return 'No date';
  const days = Math.floor((now.getTime() - then.getTime()) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'This week';
  if (days < 31) return 'This month';
  if (days < 366) return 'This year';
  return 'Earlier';
}

/** Bucket order, so groups read chronologically rather than alphabetically. */
const DATE_ORDER = [
  'Today',
  'Yesterday',
  'This week',
  'This month',
  'This year',
  'Earlier',
  'No date',
];

export interface FinderGroup {
  key: string;
  label: string;
  accent: string;
  items: LibraryItem[];
}

/** Group items for one grouping mode, preserving a stable, meaningful order. */
export function groupItems(items: LibraryItem[], groupBy: GroupBy, now: Date): FinderGroup[] {
  const buckets = new Map<string, FinderGroup>();

  for (const item of items) {
    const label =
      groupBy === 'discipline'
        ? disciplineLabelFor(item)
        : groupBy === 'kind'
          ? kindLabelFor(item)
          : dateBucketFor(item, now);
    const accent = groupBy === 'discipline' ? accentFor(item) : UNFILED_ACCENT;
    const existing = buckets.get(label);
    if (existing) existing.items.push(item);
    else buckets.set(label, { key: label, label, accent, items: [item] });
  }

  const groups = [...buckets.values()];
  if (groupBy === 'date') {
    groups.sort((a, b) => DATE_ORDER.indexOf(a.label) - DATE_ORDER.indexOf(b.label));
    return groups;
  }
  // Unfiled always sits last: it is a holding place, not a category.
  groups.sort((a, b) => {
    if (a.label === UNFILED_LABEL) return 1;
    if (b.label === UNFILED_LABEL) return -1;
    return a.label.localeCompare(b.label);
  });
  return groups;
}

export interface RailEntry {
  key: string;
  label: string;
  accent: string;
  count: number;
}

/**
 * The source list. Always shows every discipline even at zero, so the shape of
 * the workspace is legible before anything has been filed, and shows Unfiled
 * only when something is actually sitting there.
 */
export function buildRail(items: LibraryItem[]): { filed: RailEntry[]; unfiled: RailEntry | null } {
  const counts = new Map<string, number>();
  for (const item of items) {
    const label = disciplineLabelFor(item);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const filed = DISCIPLINES.map((d) => ({
    key: d,
    label: DISCIPLINE_LABEL[d],
    accent: DISCIPLINE_ACCENT[d],
    count: counts.get(DISCIPLINE_LABEL[d]) ?? 0,
  }));
  const unfiledCount = counts.get(UNFILED_LABEL) ?? 0;
  return {
    filed,
    unfiled:
      unfiledCount > 0
        ? { key: 'unfiled', label: UNFILED_LABEL, accent: UNFILED_ACCENT, count: unfiledCount }
        : null,
  };
}
