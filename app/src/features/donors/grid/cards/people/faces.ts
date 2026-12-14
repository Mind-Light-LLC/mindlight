/**
 * Face models for the people cards (pages.md, Donors; maps/donors.md, `donors-cards-people`):
 * pure functions from the page's data to what a face draws at each size (spec.md, "The card").
 * `commitments` (Pledges) sits on the default page; `directory`, `segments` and `new-donors`
 * live in the gallery. Recurring giving plans are not recorded as commitments, so the Pledges
 * face never presents cadence estimates as promises.
 */
import type { CardSizeClass } from '@features/widgets';
import { PRESETS } from '../../../donor-segment-builder/constants';
import { formatDay, formatMoney } from '../../../donor-pledges/pledgeModel';
import type { CardGiving, CardPledges, CardRead, DonorPeople } from '../../data/DonorCardData';

export type FaceState = 'loading' | 'error' | 'empty' | 'ready';
export type FaceFormat = 'count' | 'money';

export interface FaceStat {
  value: number;
  format: FaceFormat;
  label: string;
}

export interface FaceRow {
  id: string;
  title: string;
  detail: string | null;
}

export interface SavedSegmentSummary {
  id: string;
  name: string;
  count: number | null;
}

export interface PeopleFace {
  state: FaceState;
  value: number | null;
  format: FaceFormat;
  line: string;
  flag: string | null;
  caveat: string | null;
  stats: FaceStat[];
  listLabel: string;
  rows: FaceRow[];
  hidden: number;
  notes: string[];
}

export const WAITING_ON_YOU = 'Waiting on you';
export const SHORT_CONTACTS = 'Not every contact loaded';
export const RECURRING_NOTE =
  'Recurring plans are not recorded; repeat givers in the pop-up are inferred from gift history.';
export const NONE_NEW = 'No one gave for the first time in the last 45 days.';
export const PRESET_COUNT = PRESETS.length;

/** Preview row limits by card size, named for contract rule C7 (`noSilentCaps`). */
const DIRECTORY_ROWS: Record<CardSizeClass, number> = { '1x1': 0, wide: 0, tall: 4, large: 4 };
const SEGMENT_ROWS: Record<CardSizeClass, number> = { '1x1': 0, wide: 3, tall: 3, large: 3 };
const NEW_DONOR_ROWS: Record<CardSizeClass, number> = { '1x1': 0, wide: 0, tall: 4, large: 4 };

export const COMMITMENTS_POPUP = {
  sentence: 'Promises of future gifts, their installment schedules, and payments received.',
  source:
    'Open pledges in this workspace; cancelled and written-off pledges are left out of totals. Recurring giving plans are not recorded, so repeat givers in the pop-up are inferred from gift history.',
};
export const DIRECTORY_POPUP = {
  sentence: 'Every donor and CRM contact on file, with giving totals, filters, and import.',
  source:
    'Completed gifts merged with CRM contacts in this workspace, sorted largest lifetime total first.',
};
export const SEGMENTS_POPUP = {
  sentence: 'Filter donors by giving history, recency, or affinity, and save reusable groups.',
  source:
    'Saved segment definitions for this organization, plus eight built-in presets evaluated against completed gifts.',
};
export const NEW_DONORS_POPUP = {
  sentence: 'People whose first gift arrived in the last 45 days, ready for a welcome note.',
  source: 'Donors with one recorded gift, dated within the last 45 days.',
};

const plural = (n: number, word: string): string => (n === 1 ? word : `${word}s`);

function stateFace(state: FaceState, line: string, format: FaceFormat = 'count'): PeopleFace {
  const empty = { value: null, flag: null, caveat: null, stats: [], listLabel: '', rows: [] };
  return { ...empty, state, format, line, hidden: 0, notes: [] };
}

/** Pledges (`commitments`, 1x1 to 2x1): money owed across open pledges, flagging overdue rows. */
export function commitmentsFace(pledges: CardPledges, size: CardSizeClass): PeopleFace {
  if (pledges.error) return stateFace('error', 'Pledges could not load.', 'money');
  if (pledges.loading && pledges.items.length === 0) {
    return stateFace('loading', 'Loading pledges.', 'money');
  }
  if (pledges.items.length === 0)
    return stateFace('empty', 'No pledges are recorded yet.', 'money');

  const { totals, overdue, dueSoon, nextDue } = pledges;
  const line =
    totals.committed === 0
      ? 'still owed; every recorded pledge is closed'
      : totals.outstanding === 0
        ? `all ${formatMoney(totals.committed)} promised has come in`
        : overdue > 0
          ? `still owed, with ${overdue} ${plural(overdue, 'pledge')} overdue`
          : dueSoon > 0
            ? `still owed, with ${dueSoon} due within 14 days`
            : 'still owed on open pledges';

  const stats: FaceStat[] = [];
  const rows: FaceRow[] = [];
  const notes: string[] = [];
  if (size !== '1x1') {
    stats.push(
      { value: totals.committed, format: 'money', label: 'promised' },
      { value: totals.received, format: 'money', label: 'received' },
    );
    if (overdue > 0) stats.push({ value: overdue, format: 'count', label: 'overdue' });
    if (dueSoon > 0) stats.push({ value: dueSoon, format: 'count', label: 'due soon' });
    if (nextDue) {
      const match = pledges.items.find((item) => item.id === nextDue.pledgeId);
      const remaining = Math.max(0, nextDue.amount - nextDue.received);
      rows.push({
        id: nextDue.pledgeId,
        title: match?.donor_name?.trim() || 'Open pledge',
        detail: `${formatMoney(remaining)} due ${formatDay(nextDue.dueDate)}`,
      });
    }
    notes.push(RECURRING_NOTE);
  }

  return {
    state: 'ready',
    value: totals.outstanding,
    format: 'money',
    line,
    flag: overdue > 0 ? WAITING_ON_YOU : null,
    caveat: null,
    stats,
    listLabel: 'Next payment due',
    rows,
    hidden: 0,
    notes,
  };
}

/** Directory (`directory`, gallery, 1x1 to 2x2): everyone in `useDonorList`. */
export function directoryFace(people: DonorPeople, size: CardSizeClass): PeopleFace {
  if (people.error) return stateFace('error', 'Could not load your donors.');
  if (people.loading && people.donors.length === 0) {
    return stateFace('loading', 'Loading your directory.');
  }
  if (people.donors.length === 0) {
    return stateFace('empty', 'No donors or contacts are recorded yet.');
  }

  const value = people.donors.length;
  const line =
    people.giftsOnRecord === 0
      ? `${plural(value, 'contact')} on file, with no gifts recorded yet`
      : `${value === 1 ? 'person' : 'people'} in your directory`;

  const stats: FaceStat[] = [];
  if (size !== '1x1') {
    const totalGiven = people.donors.reduce((sum, d) => sum + (d.totalGiven || 0), 0);
    stats.push(
      { value: totalGiven, format: 'money', label: 'given in all' },
      {
        value: people.giftsOnRecord,
        format: 'count',
        label: `${plural(people.giftsOnRecord, 'gift')} recorded`,
      },
    );
  }

  const listed = DIRECTORY_ROWS[size];
  const sorted =
    listed > 0 ? [...people.donors].sort((a, b) => (b.totalGiven || 0) - (a.totalGiven || 0)) : [];
  const rows = sorted.slice(0, listed).map((donor, at) => ({
    id: String(donor.id ?? at),
    title: donor.name?.trim() || 'Anonymous',
    detail: (donor.giftCount || 0) > 0 ? formatMoney(donor.totalGiven || 0) : 'No gifts yet',
  }));
  const roomy = size === 'tall' || size === 'large';
  const notes =
    people.contactsTruncated && roomy
      ? ['The contacts read reached its limit, so this directory may leave people out.']
      : [];

  return {
    state: 'ready',
    value,
    format: 'count',
    line,
    flag: null,
    caveat: people.contactsTruncated ? SHORT_CONTACTS : null,
    stats,
    listLabel: 'Top donors in your directory',
    rows,
    hidden: listed > 0 ? Math.max(0, value - rows.length) : 0,
    notes,
  };
}

/** Segments (`segments`, gallery, 1x1 to 2x1): saved segments plus built-in presets. */
export function segmentsFace(
  saved: CardRead<SavedSegmentSummary>,
  giving: CardGiving,
  size: CardSizeClass,
): PeopleFace {
  if (saved.error) return stateFace('error', 'Saved segments could not load.');
  if (saved.loading && saved.items.length === 0) {
    return stateFace('loading', 'Loading saved segments.');
  }
  if (giving.set.countedGifts === 0 && saved.items.length === 0) {
    return stateFace('empty', 'No gifts or saved segments are recorded yet.');
  }

  const value = saved.items.length;
  const line =
    value === 0
      ? `saved segments, with ${PRESET_COUNT} built-in presets ready`
      : `${plural(value, 'saved segment')}, plus ${PRESET_COUNT} built-in presets`;

  const stats: FaceStat[] = [];
  const notes: string[] = [];
  if (size !== '1x1') {
    const givers = giving.set.donors.length;
    stats.push({ value: givers, format: 'count', label: `${plural(givers, 'giver')} to filter` });
    if (value === 0) notes.push('Save a filter in the pop-up to pin it above your directory.');
  }

  const listed = SEGMENT_ROWS[size];
  const rows = saved.items.slice(0, listed).map((seg) => ({
    id: seg.id,
    title: seg.name,
    detail: seg.count !== null ? `${seg.count} at save` : null,
  }));

  return {
    state: 'ready',
    value,
    format: 'count',
    line,
    flag: null,
    caveat: null,
    stats,
    listLabel: 'Saved donor segments',
    rows,
    hidden: listed > 0 ? Math.max(0, value - rows.length) : 0,
    notes,
  };
}

/** New donors (`new-donors`, gallery, 1x1 to 2x2): first gift within the last 45 days. */
export function newDonorsFace(people: DonorPeople, size: CardSizeClass): PeopleFace {
  if (people.error) return stateFace('error', 'Could not load your donors.');
  if (people.loading && people.donors.length === 0) {
    return stateFace('loading', 'Loading your donors.');
  }
  if (people.giftsOnRecord === 0) {
    return stateFace('empty', 'No gifts are recorded yet, so no first-time givers can be listed.');
  }

  const value = people.newDonors.length;
  const line = value === 0 ? NONE_NEW : `first-time ${plural(value, 'giver')} in the last 45 days`;
  const stats: FaceStat[] =
    size !== '1x1' && value > 0
      ? [
          {
            value: people.newDonors.reduce((sum, d) => sum + (d.totalGiven || 0), 0),
            format: 'money',
            label: 'given in first gifts',
          },
        ]
      : [];

  const listed = NEW_DONOR_ROWS[size];
  const rows = people.newDonors.slice(0, listed).map((donor, at) => ({
    id: String(donor.id ?? at),
    title: donor.name?.trim() || 'Anonymous',
    detail: formatMoney(donor.totalGiven || 0),
  }));

  return {
    state: 'ready',
    value,
    format: 'count',
    line,
    flag: value > 0 ? WAITING_ON_YOU : null,
    caveat: people.contactsTruncated ? SHORT_CONTACTS : null,
    stats,
    listLabel: 'First-time givers in the last 45 days',
    rows,
    hidden: listed > 0 ? Math.max(0, value - rows.length) : 0,
    notes: [],
  };
}
