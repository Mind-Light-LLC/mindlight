/**
 * The sentence under Home's title, in Phil's voice (spec.md, "The page"). Built by code from
 * the provider's counts, never by a model: what waits on the viewer, by the `waiting` face's
 * own rule, then what is due this week. A failed read is named, a read still out is left
 * unsaid, and no number is ever guessed.
 */
import type { HomePageData, HomePageReads } from './data/HomePageDataProvider';
import { waitingFace } from './cards/attention/waitingFace';

/** One run of text. `strong` runs are the numbers the eye should land on. */
export interface HomeSentencePart {
  text: string;
  strong: boolean;
}

export type HomeSentenceInput = Pick<HomePageData, 'ledger' | 'myTasks' | 'reads' | 'week'>;

/** Every read the week's list is built from. */
const WEEK_READS: Array<keyof HomePageReads> = ['grants', 'bills', 'pledges', 'events', 'myTasks'];
const DAY_MS = 86_400_000;
const plain = (text: string): HomeSentencePart => ({ text, strong: false });
const strong = (text: string): HomeSentencePart => ({ text, strong: true });
const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many);

function waitingParts(input: HomeSentenceInput): HomeSentencePart[] {
  const face = waitingFace(input, 'wide');
  if (face.state === 'loading') return [];
  if (face.state !== 'ready') return [plain('I could not check what is waiting on you just now.')];
  const { drafts, tasks } = face.counts;
  if (drafts === 0 && tasks === 0) return [plain('Nothing is waiting on you.')];
  const parts = [plain('You have ')];
  if (drafts > 0) parts.push(strong(`${drafts} Phil ${plural(drafts, 'draft', 'drafts')}`));
  if (drafts > 0) parts.push(plain(tasks > 0 ? ' to decide and ' : ' to decide'));
  if (tasks > 0) parts.push(strong(`${tasks} ${plural(tasks, 'task', 'tasks')}`));
  if (tasks > 0) parts.push(plain(plural(tasks, ' from a teammate', ' from teammates')));
  return [...parts, plain('.')];
}

/** Whole days between two YYYY-MM-DD days, the same in every time zone. */
function daysBetween(from: string, to: string): number {
  const utc = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

function weekParts(input: HomeSentenceInput): HomeSentencePart[] {
  const states = WEEK_READS.map((name) => input.reads[name].state);
  if (states.includes('failed')) return [plain("I could not read all of this week's dates.")];
  if (states.includes('loading')) return [];
  const { items, from } = input.week;
  if (items.length === 0) return [plain('Nothing is due this week.')];
  const days = daysBetween(from, items[0].day);
  const when = days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
  const count = items.length === 1 ? 'One thing' : `${items.length} things`;
  const rest = items.length === 1 ? ' is due this week, ' : ' are due this week, the first ';
  return [strong(count), plain(rest), strong(when), plain('.')];
}

/** Home's sentence, or null while nothing it counts has loaded. */
export function buildHomePhilSentence(input: HomeSentenceInput): HomeSentencePart[] | null {
  const first = waitingParts(input);
  const second = weekParts(input);
  if (first.length === 0 && second.length === 0) return null;
  return first.length && second.length ? [...first, plain(' '), ...second] : [...first, ...second];
}
