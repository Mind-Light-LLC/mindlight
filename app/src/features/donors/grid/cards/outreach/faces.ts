/**
 * Face models for the outreach cards (pages.md, Donors; maps/donors.md): pure functions from
 * the page's data to what a face draws at each size (spec.md, "The card"). Outreach counts
 * the drafts waiting on approval, Thank-you notes the recent givers not yet thanked in Mind
 * Light, and the gallery's Automations the drafts its rules left waiting. Every figure is a
 * count the reads hold. Open, click and reply rates are recorded nowhere, so no face has a
 * field for one, and what a read leaves out is named in one plain sentence.
 */
import type { CardSizeClass } from '@features/widgets';
import type { OutreachApprovalItem } from '../../../donor-outreach-log/outreachModel';
import { formatRelativeTime } from '../../../donor-outreach-log/outreachTime';
import type { CardOutreach, DonorPeople } from '../../data/DonorCardData';

/** Loading, could not load, nothing recorded, ready (spec.md, "The card"). */
export type FaceState = 'loading' | 'error' | 'empty' | 'ready';

/** A count and the words after it: "12 sent recently". */
export interface FaceStat {
  value: number;
  label: string;
}

/** One draft on a larger face: its subject, and one detail at the end of the row. */
export interface FaceRow {
  id: string;
  title: string;
  detail: string | null;
}

export interface OutreachFace {
  state: FaceState;
  /** The one number. Null unless ready, so nothing stands in for a missing figure. */
  value: number | null;
  /** One line under the number, or the state's own sentence. */
  line: string;
  /** Who the drafts wait on, in the flag's words. Null when nobody is needed. */
  flag: string | null;
  stats: FaceStat[];
  /** The list's name for a screen reader. */
  listLabel: string;
  rows: FaceRow[];
  /** Drafts a capped list leaves out; the pop-up holds them all. */
  hidden: number;
  /** One plain sentence for each thing the reads leave out. */
  notes: string[];
}

/** The person looking, and the moment the page's figures were computed. */
export interface Viewer {
  /** May approve a send, by the rule the Outreach queue approves by (`isAdminOrFounder`). */
  canApprove: boolean;
  asOf: Date;
}

/** access.md: "Waiting on you" lists only what you are allowed to approve. */
export const WAITING_ON_YOU = 'Waiting on you';
export const WAITING_ON_LEADER = 'Waiting on a leader';

/** Sent is read from the newest 50 activity entries (`useOutreachActivity`). */
export const SENT_NOTE = 'Sent counts only the newest 50 entries in your activity log.';
export const NO_RATES = 'Open, click and reply rates are not recorded, so none are shown.';
export const SENT_FAILED = 'Recent sends could not load, so none are counted.';
export const WAITING_FAILED = 'Drafts waiting on approval could not load.';
export const OUTREACH_EMPTY = 'Nothing is waiting on approval, and no recent send is recorded.';
export const NONE_TO_THANK = 'No recent gift is waiting on a thank-you.';

/** What each pop-up says under its name, and where its numbers come from. */
export const OUTREACH_POPUP = {
  sentence: 'Write a mailer, approve what Phil drafted, and see what was sent.',
  source:
    'Waiting counts outreach drafts among the 50 newest items waiting on approval. Sent counts sends and approvals in the newest 50 entries of your activity log. Open, click and reply rates are not recorded.',
};
export const THANKS_POPUP = {
  sentence: 'Recent givers with a gift not yet thanked in Mind Light, as Today lists them.',
  source:
    'A gift counts as thanked once an approved thank-you email sends from Mind Light. A thank-you by phone or on paper is not recorded, so it does not count.',
};
export const AUTOMATIONS_POPUP = {
  sentence: 'The rules Phil follows without asking, and what they did this week.',
  source:
    'The card counts drafts waiting on approval that name the rule that made them, among the 50 newest items waiting. No rule sends anything: every draft waits for a person.',
};

/** How many drafts each size lists. Automations is never taller than one row. */
const OUTREACH_ROWS: Record<CardSizeClass, number> = { '1x1': 0, wide: 0, tall: 4, large: 4 };
const RULE_ROWS: Record<CardSizeClass, number> = { '1x1': 0, wide: 3, tall: 3, large: 3 };

const plural = (n: number, word: string): string => (n === 1 ? word : `${word}s`);

const titleOf = (item: OutreachApprovalItem): string => item.subject ?? item.title;

const flagFor = (count: number, viewer: Viewer): string | null => {
  if (count === 0) return null;
  return viewer.canApprove ? WAITING_ON_YOU : WAITING_ON_LEADER;
};

function stateFace(state: FaceState, line: string): OutreachFace {
  const none = {
    value: null,
    flag: null,
    stats: [],
    listLabel: '',
    rows: [],
    hidden: 0,
    notes: [],
  };
  return { ...none, state, line };
}

/**
 * Outreach: the drafts waiting on approval, the count the pop-up's Waiting tab shows, then
 * what was sent recently and the drafts themselves as the card grows. A draft stays on the
 * face until it is approved or dismissed in the pop-up.
 */
export function outreachFace(
  outreach: CardOutreach,
  size: CardSizeClass,
  viewer: Viewer,
): OutreachFace {
  const { waiting, sent } = outreach;
  if (waiting.error) return stateFace('error', WAITING_FAILED);
  const nothingWaits = waiting.items.length === 0;
  const sentPending = sent.loading && sent.items.length === 0;
  if (nothingWaits && (waiting.loading || sentPending)) {
    return stateFace('loading', 'Loading outreach.');
  }
  if (nothingWaits && !sent.error && sent.items.length === 0) {
    return stateFace('empty', OUTREACH_EMPTY);
  }
  const value = waiting.items.length;
  const stats: FaceStat[] = [];
  const notes: string[] = [];
  if (size !== '1x1') {
    if (sent.error) notes.push(SENT_FAILED);
    else if (!sentPending) {
      stats.push({ value: sent.items.length, label: 'sent recently' });
      notes.push(SENT_NOTE);
    }
    notes.push(NO_RATES);
  }
  const listed = OUTREACH_ROWS[size];
  const rows = waiting.items.slice(0, listed).map((item) => ({
    id: item.id,
    title: titleOf(item),
    detail: formatRelativeTime(item.createdAt, viewer.asOf.getTime()),
  }));
  return {
    state: 'ready',
    value,
    line:
      value === 0
        ? 'Nothing is waiting on approval.'
        : `${plural(value, 'draft')} waiting on approval`,
    flag: flagFor(value, viewer),
    stats,
    listLabel: 'Drafts waiting on approval',
    rows,
    hidden: listed > 0 ? value - rows.length : 0,
    notes,
  };
}

/**
 * Thank-you notes: recent givers with a gift not yet thanked in Mind Light. That is
 * `people.thankYousOpen`, the `openThankYous` list Today shows under "Say thank you", so
 * this count and Today's never differ (questions.md, Donors 5: no marking thanks by hand).
 * Only a gift row can be thanked in Mind Light, and the list is built from gift rows alone,
 * so the contacts read cannot shorten it: this card is empty or ready, never failed.
 */
export function thanksFace(people: DonorPeople, giftRows: number): OutreachFace {
  if (giftRows === 0) {
    return stateFace('empty', 'No gifts are recorded yet, so no gift is waiting on a thank-you.');
  }
  const value = people.thankYousOpen.length;
  const line =
    value === 0 ? NONE_TO_THANK : `recent ${plural(value, 'giver')} not yet thanked in Mind Light`;
  return { ...stateFace('ready', line), value, flag: value > 0 ? WAITING_ON_YOU : null };
}

/**
 * Automations: the drafts the organization's rules left waiting on approval, the ones whose
 * work item names the rule that made it (`deriveOrigin`). A rule never sends, so each draft
 * waits for a person. The rules themselves are read and checked when the pop-up opens.
 */
export function automationsFace(
  outreach: CardOutreach,
  giftRows: number,
  size: CardSizeClass,
  viewer: Viewer,
): OutreachFace {
  const { waiting } = outreach;
  if (waiting.error) return stateFace('error', WAITING_FAILED);
  if (waiting.loading && waiting.items.length === 0) {
    return stateFace('loading', 'Loading drafts from your rules.');
  }
  if (giftRows === 0) {
    return stateFace('empty', 'No gifts are recorded yet, so your rules have nobody to act on.');
  }
  const fromRules = waiting.items.filter((item) => item.origin?.kind === 'automation');
  const value = fromRules.length;
  const listed = RULE_ROWS[size];
  const rows = fromRules.slice(0, listed).map((item) => ({
    id: item.id,
    title: titleOf(item),
    detail: item.origin?.label ?? null,
  }));
  return {
    state: 'ready',
    value,
    line:
      value === 0
        ? 'Nothing from your rules is waiting on approval.'
        : `${plural(value, 'draft')} from your rules, waiting on approval`,
    flag: flagFor(value, viewer),
    stats: [],
    listLabel: 'Drafts from your rules',
    rows,
    hidden: listed > 0 ? value - rows.length : 0,
    notes: [],
  };
}
