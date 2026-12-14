/**
 * Pure face models for the Answer Library (`library`), Grant Guide (`playbooks`), and
 * Audit log (`audit`) cards. Every face renders loading, failed (with retry on the frame),
 * empty, or ready, using only figures recorded in the workspace.
 */
import type { AuditEvent, AuditEventType, PhilGrantPlaybookRow } from '@api';
import {
  emptyCardState,
  type CardEmptyCopy,
  type CardSizeClass,
  type CardState,
  type FeedModel,
  type FigureModel,
  type StencilView,
} from '@features/widgets';
import type { GrantsPageData, GrantsReadState } from '../../data/GrantsPageDataProvider';
import {
  isAnswerStale,
  type AnswerLibraryEntry,
} from '../../../workspace-v2/portfolio/answerLibraryModel';
import {
  applicationTitle,
  type EnrichedApplicationRow,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import { EVENT_TYPE_LABELS } from '../../../workspace-v2/portfolio/audit/OrgAuditRow';

/** The number on a face and the words after it, so only the digits animate. */
export interface FaceFigure {
  value: number;
  unit: string;
}

/** Every face is loading, failed, empty, or ready. */
export type FaceModel<Ready> =
  | { state: 'loading' }
  | { state: 'failed'; sentence: string }
  | { state: 'empty'; sentence: string }
  | ({ state: 'ready' } & Ready);

/** Maps a face model to the state the shared card frame draws. */
export function cardStateOf(
  face: FaceModel<object>,
  retry: () => void,
  empty: CardEmptyCopy,
): CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry };
  if (face.state === 'empty') return emptyCardState(empty, face.sentence);
  return { status: 'ready' };
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

function countText(n: number): string {
  return Math.max(0, Math.round(n)).toLocaleString('en-US');
}

const DAY = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

function formattedDay(iso: string | null | undefined): string | null {
  if (typeof iso !== 'string' || iso.trim() === '') return null;
  const time = Date.parse(iso.trim());
  return Number.isNaN(time) ? null : DAY.format(new Date(time));
}

/* Answer Library */

export interface AnswerRow {
  id: string;
  label: string;
  /** Word count and date when recorded, or null when neither is on record. */
  meta: string | null;
  /** "Stale" or "Reused Nx" when recorded; null when no reuse count was captured. */
  tag: string | null;
  stale: boolean;
}

export interface LibraryReady {
  figure: FaceFigure;
  line: string;
  /** Set when at least one current answer is older than 6 months and needs review. */
  needsPerson: boolean;
  rows: AnswerRow[];
  /** Hidden count when the card caps the list. */
  more: string | null;
  /** Plain provenance or reuse note at the foot of the card. */
  note: string;
}

const ANSWER_ROWS: Record<CardSizeClass, number> = { '1x1': 0, wide: 2, tall: 3, large: 4 };

function entryIsStale(entry: AnswerLibraryEntry, now: Date): boolean {
  if (typeof entry.updatedAt === 'string' && entry.updatedAt.trim() !== '') {
    return isAnswerStale(entry.updatedAt, now);
  }
  return entry.stale === true;
}

function positiveReuse(entry: AnswerLibraryEntry): number | null {
  const count = entry.reuseCount;
  return typeof count === 'number' && Number.isFinite(count) && count > 0
    ? Math.floor(count)
    : null;
}

function toAnswerRow(entry: AnswerLibraryEntry, now: Date): AnswerRow {
  const stale = entryIsStale(entry, now);
  const reuses = positiveReuse(entry);
  const parts: string[] = [];
  if (typeof entry.wordCount === 'number' && entry.wordCount > 0) {
    parts.push(`${entry.wordCount} ${plural(entry.wordCount, 'word', 'words')}`);
  }
  const day = formattedDay(entry.updatedAt);
  if (day) parts.push(day);
  return {
    id: entry.id,
    label: entry.label,
    meta: parts.length > 0 ? parts.join(' · ') : null,
    tag: stale ? 'Stale' : reuses !== null ? `Reused ${reuses}x` : null,
    stale,
  };
}

function libraryLine(count: number, staleCount: number, retiredCount: number): string {
  if (staleCount > 0) {
    if (staleCount === count) {
      return plural(
        count,
        'Older than 6 months. Check it before reuse.',
        'All older than 6 months. Check before reuse.',
      );
    }
    return `${staleCount} older than 6 months; ${count - staleCount} recent.`;
  }
  if (retiredCount > 0) {
    return `All updated within 6 months · ${retiredCount} retired.`;
  }
  return plural(
    count,
    'Updated within 6 months, ready to reuse.',
    'All updated within 6 months, ready to reuse.',
  );
}

function libraryNote(current: readonly AnswerLibraryEntry[]): string {
  const recorded = current.flatMap((entry) => {
    const count = positiveReuse(entry);
    return count === null ? [] : [count];
  });
  if (recorded.length < current.length) {
    return 'Reuse counts appear only where an application recorded reuse.';
  }
  const total = recorded.reduce((sum, count) => sum + count, 0);
  return `Reused ${total} ${plural(total, 'time', 'times')} across recorded applications.`;
}

export function libraryFace(
  input: Pick<GrantsPageData, 'library' | 'reads'>,
  size: CardSizeClass,
  now: Date = new Date(),
): FaceModel<LibraryReady> {
  const read = input.reads.library;
  if (read.state === 'loading') return { state: 'loading' };
  if (read.state === 'failed') {
    return { state: 'failed', sentence: 'Could not load your Answer Library.' };
  }
  const { current, history } = input.library;
  if (current.length === 0 && history.length === 0) {
    return {
      state: 'empty',
      sentence: 'No saved answers yet. Upload a past application or approve an answer to start.',
    };
  }
  if (current.length === 0) {
    return {
      state: 'ready',
      figure: { value: 0, unit: 'current answers' },
      line: `${history.length} retired ${plural(history.length, 'answer', 'answers')} on record.`,
      needsPerson: false,
      rows: [],
      more: null,
      note: 'Turn on retired answers inside to review or restore them.',
    };
  }
  const staleCount = current.filter((entry) => entryIsStale(entry, now)).length;
  const rows = current.slice(0, ANSWER_ROWS[size]).map((entry) => toAnswerRow(entry, now));
  const left = current.length - rows.length;
  return {
    state: 'ready',
    figure: { value: current.length, unit: plural(current.length, 'answer', 'answers') },
    line: libraryLine(current.length, staleCount, history.length),
    needsPerson: staleCount > 0,
    rows,
    more:
      rows.length > 0 && left > 0
        ? `${left} more ${plural(left, 'answer', 'answers')} in the full list.`
        : null,
    note: libraryNote(current),
  };
}

/* Grant Guide and Audit log: one-fact gallery faces, fixed at 1x1 */

export interface FactReady {
  figure: FaceFigure;
  line: string;
  note: string;
}

export interface PlaybooksFaceInput {
  state: GrantsReadState;
  playbooks: readonly PhilGrantPlaybookRow[];
}

export function playbooksFace(input: PlaybooksFaceInput): FaceModel<FactReady> {
  if (input.state === 'loading') return { state: 'loading' };
  if (input.state === 'failed') {
    return { state: 'failed', sentence: 'Could not load the Grant Guide.' };
  }
  const count = input.playbooks.length;
  if (count === 0) {
    return { state: 'empty', sentence: 'No grant guidance is published yet.' };
  }
  const first = input.playbooks[0];
  const label = `${first.title} · v${first.version}`;
  return {
    state: 'ready',
    figure: { value: count, unit: plural(count, 'guide', 'guides') },
    line: count === 1 ? label : `Active: ${label}`,
    note: 'Standing rules and funder playbooks Phil follows.',
  };
}

export interface AuditFaceInput {
  state: GrantsReadState;
  events: readonly AuditEvent[];
  applications: readonly EnrichedApplicationRow[];
}

export function eventTypeLabel(eventType: string): string {
  return EVENT_TYPE_LABELS[eventType as AuditEventType] ?? 'Grant update';
}

export function auditFace(input: AuditFaceInput): FaceModel<FactReady> {
  if (input.state === 'loading') return { state: 'loading' };
  if (input.state === 'failed') {
    return { state: 'failed', sentence: 'Could not load the audit log.' };
  }
  const count = input.events.length;
  if (count === 0) {
    return { state: 'empty', sentence: 'No grant audit events on record yet.' };
  }
  const latest = input.events[0];
  const matched = input.applications.find((row) => row.id === latest.applicationId);
  const appLabel = matched ? applicationTitle(matched) : 'Unlisted grant application';
  const kind = eventTypeLabel(latest.eventType);
  const day = formattedDay(latest.createdAt);
  return {
    state: 'ready',
    figure: { value: count, unit: plural(count, 'event', 'events') },
    line: `Latest: ${kind} on ${appLabel}.`,
    note: day ? `Recorded ${day}, append-only.` : 'Append-only record across all applications.',
  };
}

/** Stencil figure model for Answer Library (count leads; table stays in pop-up). */
export function libraryModel(
  input: Pick<GrantsPageData, 'library' | 'reads'>,
  now: Date = new Date(),
): FigureModel {
  const face = libraryFace(input, '1x1', now);
  if (face.state !== 'ready') {
    return { value: { display: '0', unit: 'answers', zero: true }, line: 'No saved answers yet.' };
  }
  if (face.figure.value === 0) {
    return {
      value: { display: '0', unit: face.figure.unit, zero: true },
      status: { label: 'Retired only', tone: 'quiet' },
      line: face.line,
      action: { label: 'Open library' },
    };
  }
  return {
    value: { display: countText(face.figure.value), unit: face.figure.unit },
    status: face.needsPerson
      ? { label: 'Check before reuse', tone: 'warn' }
      : { label: 'Ready to reuse', tone: 'ok' },
    line: face.line,
    action: { label: 'Open library' },
  };
}

/** Stencil figure model for Grant Guide (redacts playbook title at summary). */
export function playbooksModel(input: PlaybooksFaceInput, view?: StencilView): FigureModel {
  const face = playbooksFace(input);
  if (face.state !== 'ready') {
    return {
      value: { display: '0', unit: 'guides', zero: true },
      line: 'No grant guidance is published yet.',
    };
  }
  return {
    value: { display: countText(face.figure.value), unit: face.figure.unit },
    status: { label: 'On record', tone: 'ok' },
    line:
      view?.visibility === 'summary' ? 'Standing rules and funder playbooks on record.' : face.line,
  };
}

/** Stencil feed model for Audit log; preserves `entries.length` at summary without leaking titles. */
export function auditModel(input: AuditFaceInput, view: StencilView): FeedModel {
  if (input.state !== 'ready' || input.events.length === 0) {
    return {
      entries: [],
      span: 'on record',
      zeroLine: 'No grant audit events on record yet.',
    };
  }
  if (view.visibility === 'summary') {
    return {
      entries: input.events.map((_, idx) => ({
        id: String(idx),
        title: '',
        at: '',
        when: '',
      })),
      span: 'on record',
      zeroLine: 'No grant audit events on record yet.',
    };
  }
  return {
    entries: input.events.map((ev) => {
      const matched = input.applications.find((row) => row.id === ev.applicationId);
      const appLabel = matched ? applicationTitle(matched) : 'Unlisted grant application';
      const kind = eventTypeLabel(ev.eventType);
      const day = formattedDay(ev.createdAt);
      return {
        id: ev.id || `${ev.applicationId}-${ev.orderIndex}`,
        title: `${kind} on ${appLabel}`,
        detail: ev.summary.trim() || undefined,
        at: day ? ev.createdAt : '1970-01-01T00:00:00Z',
        when: day ?? 'Recorded',
      };
    }),
    span: 'on record',
    zeroLine: 'No grant audit events on record yet.',
  };
}
