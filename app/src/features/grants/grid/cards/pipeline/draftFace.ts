/**
 * The "Application in progress" face (pages.md `draft`: 1x1 to 2x2, default 1x2; GR-04,
 * GR-06). Nothing records who is writing which application, so the card shows the one
 * edited last, labeled so (questions.md, Grants 3), unless a link named one. `pickDraft` is
 * the one rule, so the face and its pop-up always open the same application. Pure.
 */
import type { ChecklistModel, ChecklistState, StencilStatus, StencilView } from '@features/widgets';
import type { GrantsPageData } from '../../data/GrantsPageDataProvider';
import { CANONICAL_SECTIONS } from '../../workbench/workbenchModels';
import { titleFromAnswerKey } from '../../../workspace-v2/grant/answers/answerModel';
import * as display from '../../../workspace-v2/portfolio/applicationDisplay';
import { resolveApplicationDeadline } from '../../../workspace-v2/portfolio/deadlineModel';
import * as roster from '../../../workspace-v2/portfolio/rosterDisplay';
import { answerProgress, formatCompactAmount } from '../../../workspace-v2/portfolio/statusModel';
import * as trail from '../../../workspace-v2/portfolio/trailStage';
import { applicationsNotReady, isInProgress, plural } from './pipelineModel';
import type { FaceFigure, FaceModel, FaceSize as Size } from './pipelineModel';

type Row = display.EnrichedApplicationRow;

/** The application a link named, if any: the page's open link has this shape. */
export type DraftLink = { applicationId: string | null };

export interface DraftPick {
  applicationId: string;
  row: Row | null;
  fromLink: boolean;
}

/** One fact under the number: the stage, the date, the owner, the ask, the funder. */
export interface DraftFact {
  label: string;
  value: string;
  late: boolean;
}

export interface DraftReady {
  applicationId: string;
  /** Why this application: "Last edited 2 days ago", or "Opened from a link". */
  caption: string;
  title: string;
  /** Sections drafted, when the record lists the application's questions. */
  figure: FaceFigure | null;
  next: string | null;
  needsPerson: boolean;
  facts: DraftFact[];
  /** Tall and large: what the record does not hold, and how many more are in progress. */
  note: string | null;
}

export type DraftFace = FaceModel<DraftReady>;

export const DRAFT_NOT_HELD =
  'Who is working on which application is not recorded, so this is the one edited last.';

const FACT_ROWS: Record<Size, number> = { '1x1': 0, wide: 3, tall: 5, large: 5 };
const DAY_MS = 86_400_000;

function editedAt(row: Row): number | null {
  const at = Date.parse(row.updated_at ?? row.created_at ?? '');
  return Number.isNaN(at) ? null : at;
}

function lastEditedFirst(a: Row, b: Row): number {
  const gap = (editedAt(b) ?? -Infinity) - (editedAt(a) ?? -Infinity);
  return gap || display.applicationTitle(a).localeCompare(display.applicationTitle(b));
}

/** The application a link named, else the one in progress edited last, else none. */
export function pickDraft(applications: Row[], link: DraftLink): DraftPick | null {
  if (link.applicationId) {
    const row = applications.find((app) => app.id === link.applicationId) ?? null;
    return { applicationId: link.applicationId, row, fromLink: true };
  }
  const [latest] = applications.filter(isInProgress).sort(lastEditedFirst);
  return latest ? { applicationId: latest.id, row: latest, fromLink: false } : null;
}

/** "Last edited today", "yesterday" or "N days ago", in whole days as deadlines count. */
export function lastEditedCaption(row: Row, now: Date): string {
  const at = editedAt(row);
  if (at === null) return 'Last edited';
  const days = Math.max(0, Math.floor(now.getTime() / DAY_MS) - Math.floor(at / DAY_MS));
  if (days === 0) return 'Last edited today';
  return days === 1 ? 'Last edited yesterday' : `Last edited ${days} days ago`;
}

type Input = Pick<GrantsPageData, 'applications' | 'roster' | 'reads'>;

/** A name, "Unassigned", or null when the owner cannot be known (the roster did not load). */
function ownerOf(row: Row, input: Input): string | null {
  if (!row.assignee_id) return roster.UNASSIGNED_NAME;
  if (input.reads.roster.state !== 'ready') return null;
  const member = roster.rosterByTeamId(input.roster).get(row.assignee_id);
  return member ? roster.rosterDisplayName(member) : null;
}

function factsOf(row: Row, owner: string | null, now: Date): DraftFact[] {
  const deadline = resolveApplicationDeadline(row, now);
  const amount = row.amount_requested ?? 0;
  const funder = display.applicationFunder(row);
  const fact = (label: string, value: string, late = false): DraftFact => ({ label, value, late });
  const blank = answerProgress(row.question_answers, row.writing_progress).total === 0;
  const facts = [
    blank ? fact('Sections', 'None on record yet') : null,
    fact('Stage', trail.TRAIL_STAGE_LABELS[trail.trailStageIndex(row)]),
    fact('Due', deadline.none ? 'No deadline on record' : deadline.label, deadline.late),
    owner ? fact('Owner', owner) : null,
    amount > 0 ? fact('Asking', formatCompactAmount(amount)) : null,
    funder === 'Funder not specified' ? null : fact('Funder', funder),
  ];
  return facts.filter((entry): entry is DraftFact => entry !== null);
}

function nextMove(row: Row, owner: string | null, now: Date): string {
  const named = owner === roster.UNASSIGNED_NAME ? null : owner;
  const { windowClosed } = resolveApplicationDeadline(row, now);
  const move = trail.nextMoveForApplication(row, named, { windowClosed });
  return `Next: ${move.charAt(0).toLowerCase()}${move.slice(1)}.`;
}

function noteOf(pick: DraftPick, others: number): string | null {
  const more = `${others} more ${plural(others, 'application is', 'applications are')} in progress.`;
  if (pick.fromLink) return others > 0 ? more : null;
  return others > 0 ? `${DRAFT_NOT_HELD} ${more}` : DRAFT_NOT_HELD;
}

/** One application: its sections drafted and next move, then its facts as the card grows. */
export function draftFace(input: Input, link: DraftLink, size: Size, now = new Date()): DraftFace {
  const notReady = applicationsNotReady(input);
  if (notReady) return notReady;
  const pick = pickDraft(input.applications, link);
  if (!pick) return { state: 'empty', sentence: 'No application is in progress right now.' };
  const { row } = pick;
  if (!row) return { state: 'empty', sentence: 'The application this link names was not found.' };
  const { answered, total } = answerProgress(row.question_answers, row.writing_progress);
  const needsPerson = resolveApplicationDeadline(row, now).late;
  const owner = ownerOf(row, input);
  const others = input.applications.filter((app) => isInProgress(app) && app.id !== row.id);
  return {
    state: 'ready',
    applicationId: row.id,
    caption: pick.fromLink ? 'Opened from a link' : lastEditedCaption(row, now),
    title: display.applicationTitle(row),
    figure: total > 0 ? { value: answered, unit: `of ${total} sections drafted` } : null,
    next: size === '1x1' && needsPerson ? null : nextMove(row, owner, now),
    needsPerson,
    facts: factsOf(row, owner, now).slice(0, FACT_ROWS[size]),
    note: size === 'tall' || size === 'large' ? noteOf(pick, others.length) : null,
  };
}

const OPAQUE_SECTION_KEY = /^(?:q|sec|section|item|part)[_-]?\d+$/i;
const UUID_PREFIX = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;

function firstStringField(obj: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return null;
}

/** Human-readable section title; never exposes raw keys like `q1` or UUIDs. */
export function plainSectionTitle(key: string, val: unknown, index: number): string {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const named = firstStringField(
      val as Record<string, unknown>,
      'title',
      'label',
      'section',
      'question',
    );
    if (named) return named;
  }
  const canonical = CANONICAL_SECTIONS.find((spec) => spec.key === key);
  if (canonical) return canonical.title;
  const trimmed = key.trim();
  if (
    !trimmed ||
    OPAQUE_SECTION_KEY.test(trimmed) ||
    UUID_PREFIX.test(trimmed) ||
    /^\d+$/.test(trimmed)
  ) {
    return `Section ${index + 1}`;
  }
  if (/\s/.test(trimmed)) return trimmed;
  const humanized = titleFromAnswerKey(trimmed);
  if (OPAQUE_SECTION_KEY.test(humanized) || UUID_PREFIX.test(humanized)) {
    return `Section ${index + 1}`;
  }
  return humanized.charAt(0).toUpperCase() + humanized.slice(1);
}

/** Stencil checklist model for the Application in progress card. */
export function draftChecklistModel(
  input: Input,
  link: DraftLink,
  view: StencilView,
  now = new Date(),
): ChecklistModel {
  const face = draftFace(input, link, view.sizeClass, now);
  if (face.state !== 'ready') {
    return { done: 0, total: 0, items: [], zeroLine: 'No application is in progress right now.' };
  }
  const row = pickDraft(input.applications, link)?.row ?? null;
  const progress = row
    ? answerProgress(row.question_answers, row.writing_progress)
    : { answered: 0, total: 0, percent: 0 };
  if (view.visibility === 'summary') {
    return {
      done: progress.answered,
      total: progress.total,
      items: [],
      zeroLine: 'No sections drafted yet.',
    };
  }
  const raw = row?.question_answers;
  const entries =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? Object.entries(raw as Record<string, unknown>)
      : [];
  const dueFact = face.facts.find((fact) => fact.label === 'Due');
  const dueLabel = dueFact && dueFact.value !== 'No deadline on record' ? dueFact.value : undefined;
  const items: ChecklistModel['items'][number][] = entries.map(([key, val], idx) => {
    const obj =
      val && typeof val === 'object' && !Array.isArray(val)
        ? (val as Record<string, unknown>)
        : null;
    const text =
      typeof val === 'string' ? val : typeof obj?.content === 'string' ? obj.content : '';
    const rawStatus = typeof obj?.status === 'string' ? obj.status : '';
    const done = rawStatus === 'done' || text.trim().length > 0;
    const state: ChecklistState = done ? 'done' : face.needsPerson ? 'due' : 'todo';
    const status: StencilStatus = done
      ? { label: 'Drafted', tone: 'ok' }
      : face.needsPerson
        ? { label: 'Past due', tone: 'danger' }
        : { label: 'Needs answer', tone: 'warn' };
    return {
      id: key,
      title: plainSectionTitle(key, val, idx),
      detail: face.title,
      state,
      status,
      due: done ? undefined : dueLabel,
    };
  });
  return {
    done: progress.answered,
    total: Math.max(progress.total, items.length),
    items,
    zeroLine: `No sections on record yet for ${face.title}.`,
    action: { label: 'Open draft' },
  };
}
