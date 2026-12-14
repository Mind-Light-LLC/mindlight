import { describe, expect, it } from 'vitest';
import type { LibraryItem } from '@api';
import { DISCIPLINES } from '@lib/disciplines';
import {
  accentFor,
  buildRail,
  dateBucketFor,
  disciplineLabelFor,
  groupItems,
  kindLabelFor,
  UNFILED_LABEL,
} from './finderModel';

const item = (over: Partial<LibraryItem> = {}): LibraryItem =>
  ({
    id: 'i1',
    kind: 'file',
    title: 'A file',
    discipline: null,
    folder: null,
    folderLabel: null,
    createdAt: null,
    url: null,
    mimeType: null,
    fileSizeBytes: null,
    ...over,
  }) as LibraryItem;

describe('discipline colour', () => {
  it('gives each discipline its own accent', () => {
    const dev = accentFor(item({ discipline: 'development' }));
    const fin = accentFor(item({ discipline: 'finances' }));
    const prog = accentFor(item({ discipline: 'programs' }));
    expect(new Set([dev, fin, prog]).size).toBe(3);
  });

  it('leaves unfiled colourless, because it has not earned a colour', () => {
    expect(accentFor(item())).toContain('text-muted');
    expect(disciplineLabelFor(item())).toBe(UNFILED_LABEL);
  });
});

describe('kindLabelFor', () => {
  it('reads the mime, never the filename', () => {
    expect(kindLabelFor(item({ mimeType: 'application/pdf' }))).toBe('PDF');
    expect(kindLabelFor(item({ mimeType: 'image/png' }))).toBe('Image');
    expect(kindLabelFor(item({ mimeType: 'text/csv' }))).toBe('Spreadsheet');
    // A suggestive title must not influence the type.
    expect(kindLabelFor(item({ title: 'report.pdf', mimeType: null }))).toBe('Unknown');
  });
});

describe('dateBucketFor', () => {
  const now = new Date('2026-07-27T12:00:00Z');
  it('buckets by recency', () => {
    expect(dateBucketFor(item({ createdAt: '2026-07-27T09:00:00Z' }), now)).toBe('Today');
    expect(dateBucketFor(item({ createdAt: '2026-07-26T09:00:00Z' }), now)).toBe('Yesterday');
    expect(dateBucketFor(item({ createdAt: '2026-07-23T09:00:00Z' }), now)).toBe('This week');
    expect(dateBucketFor(item({ createdAt: '2025-01-01T09:00:00Z' }), now)).toBe('Earlier');
  });

  it('says so when there is no date, rather than inventing one', () => {
    expect(dateBucketFor(item(), now)).toBe('No date');
    expect(dateBucketFor(item({ createdAt: 'not-a-date' }), now)).toBe('No date');
  });
});

describe('groupItems', () => {
  const now = new Date('2026-07-27T12:00:00Z');
  const items = [
    item({ id: 'a', discipline: 'programs' }),
    item({ id: 'b', discipline: 'finances' }),
    item({ id: 'c' }),
  ];

  it('always sorts Unfiled last, because it is a holding place not a category', () => {
    const groups = groupItems(items, 'discipline', now);
    expect(groups[groups.length - 1].label).toBe(UNFILED_LABEL);
  });

  it('orders date buckets chronologically, not alphabetically', () => {
    const dated = [
      item({ id: 'x', createdAt: '2025-01-01T00:00:00Z' }),
      item({ id: 'y', createdAt: '2026-07-27T09:00:00Z' }),
    ];
    expect(groupItems(dated, 'date', now).map((g) => g.label)).toEqual(['Today', 'Earlier']);
  });

  it('keeps every item across all three groupings', () => {
    for (const mode of ['discipline', 'kind', 'date'] as const) {
      const total = groupItems(items, mode, now).reduce((n, g) => n + g.items.length, 0);
      expect(total).toBe(items.length);
    }
  });
});

describe('buildRail', () => {
  it('shows every discipline even at zero, so the shape is legible when empty', () => {
    const { filed, unfiled } = buildRail([]);
    expect(filed.map((f) => f.key)).toEqual([...DISCIPLINES]);
    expect(filed.every((f) => f.count === 0)).toBe(true);
    expect(unfiled).toBeNull();
  });

  it('shows Unfiled only when something is actually sitting there', () => {
    expect(buildRail([item({ discipline: 'programs' })]).unfiled).toBeNull();
    expect(buildRail([item()]).unfiled?.count).toBe(1);
  });
});
