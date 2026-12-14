/**
 * Face models for this page's own cards, `today` and `lapsed`: pure functions from
 * the card data to what a face draws at each size (spec.md, "The card"). A figure
 * the record does not hold is left off and named in one plain sentence, never
 * drawn as a zero or an estimate.
 */
import type { CardSizeClass } from '@features/widgets';
import { formatMoney } from '../../../donor-reports/reportsModel';
import type { AttentionDonor } from '../../../donor-attention/attentionSignals';
import type { CardGiving, DonorPeople } from '../../data/DonorCardData';

/** The size a face is drawn at: the grid's own size class. */
export type FaceSize = CardSizeClass;

/** Loading, could not load, nothing recorded, ready (spec.md, "The card"). */
export type FaceState = 'loading' | 'error' | 'empty' | 'ready';

export interface FaceStat {
  label: string;
  /** Raw, so the face can animate it; `percent` is a fraction. */
  value: number;
  format: 'count' | 'money' | 'percent';
}

export interface FacePerson {
  id: string;
  name: string;
  /** The Today list the person is on. */
  list: string;
}

export interface DonorFace {
  state: FaceState;
  /** The one number. Null unless ready, so nothing stands in for a missing figure. */
  value: number | null;
  /** One line under the number, or the state's own sentence. */
  line: string;
  /** Someone is waiting on a person. */
  flag: boolean;
  /** More figures as the card grows. */
  stats: FaceStat[];
  people: FacePerson[];
  /** Names the face leaves out; the pop-up holds them all. */
  hidden: number;
  /** One plain sentence for each thing the record does not hold or did not load. */
  notes: string[];
  /** Where the number comes from, named. */
  source: string;
}

/** How many names each size lists. */
const NAMES: Record<FaceSize, number> = { '1x1': 0, wide: 0, tall: 5, large: 4 };

/**
 * Where Today's number comes from, in the reader's words. The pop-up prints it too. To
 * thank is `openThankYous`, the rule the Today view lists by (questions.md, Donors 5).
 */
export const TODAY_SOURCE =
  'The lists on Today: to thank, gone quiet and becoming major. To thank counts recent givers with a gift not yet thanked in Mind Light. A person on two counts once.';

/** Where the `lapsed` number comes from. Dishant chose LYBUNT on 2026-11-09. */
export const LAPSED_SOURCE = 'Gave last calendar year, not yet this one (LYBUNT)';

function stateFace(state: FaceState, line: string, source: string): DonorFace {
  const face = { value: null, flag: false, stats: [], people: [], hidden: 0, notes: [] };
  return { ...face, state, line, source };
}

/** Today: the people worth a note today, counted across the lists its pop-up shows. */
export function todayFace(people: DonorPeople, size: FaceSize): DonorFace {
  if (people.error) return stateFace('error', 'Could not load your donors.', TODAY_SOURCE);
  if (people.loading && people.donors.length === 0) {
    return stateFace('loading', 'Loading your donors.', TODAY_SOURCE);
  }
  if (people.giftsOnRecord === 0) {
    const line = 'No gifts are recorded yet, so there is nobody to suggest a note for.';
    return stateFace('empty', line, TODAY_SOURCE);
  }

  const lists: Array<[string, AttentionDonor[]]> = [
    ['To thank', people.thankYousOpen],
    ['Gone quiet', people.lapsing],
    ['Becoming major', people.rising],
  ];
  const everyone = new Map<string, FacePerson>();
  for (const [list, donors] of lists) {
    for (const donor of donors) {
      const id = String(donor.id);
      if (everyone.has(id)) continue;
      everyone.set(id, { id, name: donor.name?.trim() || 'Anonymous', list });
    }
  }
  const value = everyone.size;
  const shown = [...everyone.values()].slice(0, NAMES[size]);
  const grown = size === 'wide' || size === 'large';
  const stats: FaceStat[] = grown
    ? lists.map(([label, donors]) => ({ label, value: donors.length, format: 'count' }))
    : [];
  const notes = people.contactsTruncated
    ? ['Not every contact loaded, so these lists may be short.']
    : [];
  if (size === 'large') {
    stats.push(
      { label: 'gifts this week', value: people.week.gifts, format: 'count' },
      { label: 'given this week', value: people.week.amount, format: 'money' },
    );
    const { rate, year } = people.retention;
    if (rate === null || year === null) {
      notes.push('There is no full year to compare yet, so retention is not shown.');
    } else {
      stats.push({ label: `came back in ${year}`, value: rate, format: 'percent' });
    }
  }
  return {
    state: 'ready',
    value,
    line:
      value === 0
        ? 'Nobody is waiting on a note today.'
        : `${value === 1 ? 'person' : 'people'} worth a note today`,
    flag: value > 0,
    stats,
    people: shown,
    hidden: NAMES[size] > 0 ? value - shown.length : 0,
    notes,
    source: TODAY_SOURCE,
  };
}

/**
 * Gone quiet: LYBUNT on the calendar year (Dishant, 2026-11-09), the list its
 * pop-up, `LapsedReport`, opens on. A fixed 1x1 card, so it has one size.
 */
export function lapsedFace(giving: CardGiving): DonorFace {
  const { year } = giving;
  const source = `Gave in ${year - 1}, not yet in ${year}. Calendar years, by the date each gift was received.`;
  if (giving.set.countedGifts === 0) {
    return stateFace('empty', 'No gifts are recorded yet, so nobody can be counted.', source);
  }
  if (!giving.retention.years.some((row) => row.year === year - 1)) {
    const line = `No gifts are recorded for ${year - 1}, so nobody can have gone quiet since.`;
    return stateFace('empty', line, source);
  }
  const value = giving.lybunt.length;
  const total = giving.lybunt.reduce((sum, donor) => sum + donor.lifetimeTotal, 0);
  const line =
    value === 0
      ? `Nobody who gave in ${year - 1} is missing from ${year} yet.`
      : `${formatMoney(total)} given by them to date`;
  return { ...stateFace('ready', line, source), value, flag: value > 0 };
}
