/**
 * Category resolution, pinned to the strings the LIVE table actually holds.
 *
 * WHY THIS TEST EXISTS. `getDiscoveryCategoryColor` falls back to a single teal
 * for anything it cannot resolve, which means a catalog miss is invisible: no
 * error, no warning, just a marker or a pill wearing the default. On 2026-08-16
 * a `select split_part(category,',',1), count(*) ... group by 1` against prod
 * returned 21 distinct primary categories, and only five of them resolved. The
 * rest, including "Healthcare" (10 organizations), "Arts", "Religion-Related"
 * and "Civil Rights & Social Action", were all silently rendering the fallback,
 * so the category color was carrying almost no information on the real map.
 *
 * The fixture below is that query's output, verbatim, rather than categories
 * someone imagined. It is the point of the test: aliases drift from the data
 * because the data comes from importers and enrichment, not from this file.
 */
import { describe, expect, it } from 'vitest';
import {
  DISCOVERY_CATEGORY_CATALOG,
  DISCOVERY_CATEGORY_FALLBACK_COLOR,
  getCategoryEntry,
  getDiscoveryCategoryColor,
} from './categoryCatalog';

/** Distinct `split_part(category, ',', 1)` on prod, 2026-08-16, with row counts. */
const LIVE_PRIMARY_CATEGORIES: ReadonlyArray<readonly [string, number]> = [
  ['Human Services', 13],
  ['Education', 11],
  ['Healthcare', 10],
  ['Philanthropy & Grantmaking', 6],
  ['Youth Development', 5],
  ['Community Improvement', 5],
  ['International', 4],
  ['Food', 4],
  ['Arts', 3],
  ['Housing & Shelter', 3],
  ['Health', 3],
  ['Religion-Related', 3],
  ['Civil Rights & Social Action', 3],
  ['nonprofit services', 2],
  ['Crime & Legal-Related', 2],
  ['Science & Technology', 2],
  ['Mental Health & Crisis Intervention', 1],
  ['Nonprofit Services', 1],
  ['International Affairs', 1],
  ['Environmental Quality', 1],
  ['Social Science Research', 1],
];

describe('category resolution against live data', () => {
  it('resolves every primary category present on prod', () => {
    const unresolved = LIVE_PRIMARY_CATEGORIES.filter(([name]) => !getCategoryEntry(name)).map(
      ([name, count]) => `${name} (${count} orgs)`,
    );
    expect(unresolved).toEqual([]);
  });

  it('gives each of them a color that is not the fallback', () => {
    for (const [name] of LIVE_PRIMARY_CATEGORIES) {
      expect(getDiscoveryCategoryColor(name), name).not.toBe(DISCOVERY_CATEGORY_FALLBACK_COLOR);
    }
  });

  it('matches case-insensitively, because importers disagree about case', () => {
    // "nonprofit services" and "Nonprofit Services" are both live, same concept.
    expect(getCategoryEntry('nonprofit services')?.id).toBe(
      getCategoryEntry('Nonprofit Services')?.id,
    );
  });

  it('reads only the first segment of a comma-joined category', () => {
    expect(getCategoryEntry('Healthcare, Human Services')?.id).toBe('Health & Wellness');
  });

  it('still falls back for something genuinely unknown', () => {
    // The fallback must keep working. A catalog that resolves everything is a
    // catalog that has stopped distinguishing anything.
    expect(getCategoryEntry('Underwater Basket Weaving')).toBeUndefined();
    expect(getDiscoveryCategoryColor('Underwater Basket Weaving')).toBe(
      DISCOVERY_CATEGORY_FALLBACK_COLOR,
    );
  });

  it('has no alias claimed by two entries', () => {
    // A duplicate alias makes resolution depend on catalog order, which is a
    // silent way for two categories to swap colors when one is reordered.
    const seen = new Map<string, string>();
    for (const entry of DISCOVERY_CATEGORY_CATALOG) {
      for (const alias of [entry.id, ...(entry.aliases ?? [])]) {
        const key = alias.toLowerCase();
        expect(seen.has(key), `"${alias}" claimed by ${seen.get(key)} and ${entry.id}`).toBe(false);
        seen.set(key, entry.id);
      }
    }
  });
});
