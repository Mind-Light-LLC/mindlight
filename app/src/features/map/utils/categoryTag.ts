import { getCategoryEntry } from './categoryCatalog';

/** Short uppercase tag for map pin fallbacks (replaces ML favicon / white logos). */
export function getDiscoveryCategoryTag(category: string | null | undefined): string {
  const entry = getCategoryEntry(category);
  if (!entry) return 'ORG';

  const words = entry.label
    .replace(/&/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);

  if (words.length === 0) return 'ORG';
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();

  const acronym = words.map((w) => w[0]).join('');
  if (acronym.length >= 2) return acronym.slice(0, 4).toUpperCase();

  return words[0].slice(0, 4).toUpperCase();
}
