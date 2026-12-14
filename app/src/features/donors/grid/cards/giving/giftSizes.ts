/**
 * Gift sizes: this year's gifts in three sizes, under $100, $100 to $999, and $1,000 and
 * up (questions.md, Donors 3: the default until reviewed, labeled on the card). No cut
 * points are stored anywhere, so they live here, named. A pure banding model and the face
 * drawn from it; the median is the provider's, so the face and the Reports pop-up agree.
 */
import type { CardSizeClass } from '@features/widgets';
import type { CardGiving } from '../../data/DonorCardData';
import { THIS_YEAR, emptyFace, isRoomy, plural, shortRead } from './faces';
import type { FaceBars, FaceStat, GivingFace } from './faces';

/** Where each size after the first begins, in dollars. */
export const GIFT_SIZE_BREAKS = [100, 1000] as const;

/** One label per size, smallest first, as the face draws them. */
export const GIFT_SIZE_LABELS = ['Under $100', '$100 to $999', '$1,000 and up'] as const;

/** The size a gift falls in, as an index into `GIFT_SIZE_LABELS`. */
export function sizeOf(amount: number): number {
  return GIFT_SIZE_BREAKS.filter((from) => amount >= from).length;
}

/** How many gifts fall in each size. Every gift counts once, so the counts add up. */
export function countBySize(amounts: readonly number[]): number[] {
  const counts = GIFT_SIZE_LABELS.map(() => 0);
  for (const amount of amounts) counts[sizeOf(amount)] += 1;
  return counts;
}

export function giftSizesFace(giving: CardGiving, size: CardSizeClass): GivingFace {
  const { amounts, average, median, year } = giving.thisYear;
  if (giving.set.countedGifts === 0) {
    return emptyFace('No gifts are recorded yet, so there are no sizes to show.');
  }
  if (amounts.length === 0 || median === null) {
    return emptyFace(`No gifts are recorded since January 1, ${year}, so there are no sizes yet.`);
  }
  const roomy = isRoomy(size);
  const read = shortRead(giving, roomy);
  const counts = countBySize(amounts);
  const top = Math.max(...counts);
  const bars: FaceBars | null =
    size === '1x1'
      ? null
      : {
          label: 'Gifts by size',
          kind: 'rows',
          format: 'count',
          items: GIFT_SIZE_LABELS.map((label, at) => ({
            label,
            value: counts[at],
            share: top > 0 ? counts[at] / top : 0,
          })),
        };
  const stats: FaceStat[] = [];
  const notes: string[] = [];
  if (roomy) {
    stats.push({ value: amounts.length, format: 'count', label: plural(amounts.length, 'gift') });
    if (average !== null) stats.push({ value: average, format: 'money', label: 'average gift' });
    const unpriced = amounts.filter((amount) => !(amount > 0)).length;
    if (unpriced > 0) {
      notes.push(
        `${unpriced} ${unpriced === 1 ? 'gift has' : 'gifts have'} no amount recorded, counted under $100.`,
      );
    }
  }
  return {
    state: 'ready',
    value: median,
    format: 'money',
    line: `median gift in ${year}, ${THIS_YEAR}`,
    caveat: read.caveat,
    stats,
    bars,
    notes: [...notes, ...read.notes],
  };
}
