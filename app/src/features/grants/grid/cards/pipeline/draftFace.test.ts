import { describe, expect, it } from 'vitest';
import { cardSize, type StencilView } from '@features/widgets';
import type { EnrichedApplicationRow as Row } from '../../../workspace-v2/hooks/usePortfolioData';
import type { RosterRow } from '../../../workspace-v2/hooks/usePortfolioData';
import { formatCompactAmount } from '../../../workspace-v2/portfolio/statusModel';
import type { GrantsPageReads, GrantsRead } from '../../data/GrantsPageDataProvider';
import {
  DRAFT_NOT_HELD,
  draftChecklistModel,
  draftFace,
  lastEditedCaption,
  pickDraft,
  plainSectionTitle,
} from './draftFace';

const NOW = new Date('2026-11-10T12:00:00Z');
const READY: GrantsRead = { state: 'ready', error: null };
const NO_LINK = { applicationId: null };
const ROSTER = [{ id: 'team-1', full_name: 'Dana Whitfield' }] as RosterRow[];
const app = (id: string, fields: Partial<Row> = {}) =>
  ({
    id,
    status: 'in_progress',
    grant_opportunity: { title: `Grant ${id}`, funder_name: `Funder ${id}`, deadline: null },
    ...fields,
  }) as Row;

const WRITING = app('writing', {
  updated_at: '2026-11-08T10:00:00Z',
  question_answers: { q1: { content: 'Our mission' }, q2: { content: ' ' }, q3: 'Who we serve' },
  reminder_date: '2026-11-22',
  assignee_id: 'team-1',
  amount_requested: 200_000,
});
const DRAFTED = app('drafted', {
  updated_at: '2026-11-09T09:00:00Z',
  phil_drafted_at: '2026-11-09T09:00:00Z',
  assignee_id: 'team-gone',
  grant_opportunity: null,
});
const SAVED = app('saved', { status: 'saved', updated_at: '2026-11-10T08:00:00Z' });
const SENT = app('sent', { status: 'submitted', updated_at: '2026-11-10T09:00:00Z' });
const ALL = [WRITING, DRAFTED, SAVED, SENT];

type Size = '1x1' | 'wide' | 'tall' | 'large';
type Over = Partial<GrantsPageReads>;
const READS = { applications: READY, roster: READY, milestones: READY, library: READY };
function face(rows: Row[], size: Size, link: string | null = null, over: Over = {}) {
  const input = { applications: rows, roster: ROSTER, reads: { ...READS, ...over } };
  return draftFace(input, { applicationId: link }, size, NOW);
}
const facts = (model: ReturnType<typeof face>) => (model.state === 'ready' ? model.facts : []);

describe('pickDraft', () => {
  it('takes the application a link named, else the one in progress edited last', () => {
    const latest = { applicationId: 'drafted', row: DRAFTED, fromLink: false };
    expect(pickDraft(ALL, NO_LINK)).toEqual(latest);
    expect(pickDraft(ALL, { applicationId: 'sent' })).toMatchObject({ row: SENT, fromLink: true });
    expect(pickDraft(ALL, { applicationId: 'gone' })).toMatchObject({ row: null, fromLink: true });
    expect(pickDraft([SAVED, SENT], NO_LINK)).toBeNull();
  });

  it('puts an application with no edit date last, and settles a tie by title', () => {
    const undated = app('b-undated');
    const twin = app('a-twin', { updated_at: WRITING.updated_at });
    expect(pickDraft([undated, WRITING], NO_LINK)?.applicationId).toBe('writing');
    expect(pickDraft([WRITING, twin], NO_LINK)?.applicationId).toBe('a-twin');
    expect(pickDraft([undated], NO_LINK)?.applicationId).toBe('b-undated');
  });

  it('labels it by whole days since its last edit, as deadlines are counted', () => {
    const at = (fields: Partial<Row>) => lastEditedCaption(app('a', fields), NOW);
    expect(at({ updated_at: '2026-11-10T01:00:00Z' })).toBe('Last edited today');
    expect(lastEditedCaption(DRAFTED, NOW)).toBe('Last edited yesterday');
    expect(lastEditedCaption(WRITING, NOW)).toBe('Last edited 2 days ago');
    expect(at({ created_at: '2026-11-03T00:00:00Z' })).toBe('Last edited 7 days ago');
    expect(at({})).toBe('Last edited');
  });
});

describe('draftFace', () => {
  it('waits for the applications read, and says when there is nothing to show', () => {
    const loading: Over = { applications: { state: 'loading', error: null } };
    expect(face(ALL, '1x1', null, loading)).toEqual({ state: 'loading' });
    const none = 'No application is in progress right now.';
    expect(face([SAVED, SENT], '1x1')).toEqual({ state: 'empty', sentence: none });
    const gone = 'The application this link names was not found.';
    expect(face(ALL, '1x1', 'gone')).toEqual({ state: 'empty', sentence: gone });
  });

  it('shows the sections drafted and the next move at 1x1', () => {
    expect(face(ALL, '1x1', 'writing')).toMatchObject({
      caption: 'Opened from a link',
      figure: { value: 2, unit: 'of 3 sections drafted' },
      next: 'Next: answer 1 question.',
      needsPerson: false,
      facts: [],
      note: null,
    });
  });

  it('says why it chose the application, and what it cannot know, where it has room', () => {
    const tall = face(ALL, 'tall');
    expect(tall).toMatchObject({
      applicationId: 'drafted',
      caption: 'Last edited yesterday',
      title: 'Untitled application',
      figure: null,
      // The owner is not on the roster, so the move names nobody.
      next: 'Next: ask for a green light.',
      note: `${DRAFT_NOT_HELD} 1 more application is in progress.`,
    });
    expect(facts(tall).map((fact) => [fact.label, fact.value])).toEqual([
      ['Sections', 'None on record yet'],
      ['Stage', 'Green light'],
      ['Due', 'No deadline on record'],
    ]);
  });

  it('names the owner, the ask and the funder, and the owner only when the roster loaded', () => {
    const tall = facts(face([WRITING], 'tall'));
    expect(tall.map((fact) => [fact.label, fact.value])).toEqual([
      ['Stage', 'Write'],
      ['Due', '12 days left'],
      ['Owner', 'Dana Whitfield'],
      ['Asking', formatCompactAmount(200_000)],
      ['Funder', 'Funder writing'],
    ]);
    expect(facts(face([WRITING], 'wide'))).toEqual(tall.slice(0, 3));
    const down = face([WRITING], 'tall', null, { roster: { state: 'failed', error: 'down' } });
    expect(facts(down).map((fact) => fact.label)).toEqual(['Stage', 'Due', 'Asking', 'Funder']);
    const owner = facts(face([app('mine')], 'tall')).find((fact) => fact.label === 'Owner');
    expect(owner?.value).toBe('Unassigned');
    const nudge = face([{ ...DRAFTED, assignee_id: 'team-1' }], '1x1');
    expect(nudge).toMatchObject({ next: 'Next: nudge Dana Whitfield.' });
  });

  it('flags late work, and gives the 1x1 line to the flag', () => {
    const late = app('late', { reminder_date: '2026-11-08', updated_at: '2026-11-09T00:00:00Z' });
    expect(face([late], '1x1')).toMatchObject({ needsPerson: true, next: null });
    const tall = face([late], 'tall');
    expect(tall).toMatchObject({ needsPerson: true, next: 'Next: start writing.' });
    expect(facts(tall)[2]).toEqual({ label: 'Due', value: '2 days overdue', late: true });
  });
});

describe('plainSectionTitle and draftChecklistModel', () => {
  it('replaces raw keys and UUIDs with plain section titles', () => {
    expect(plainSectionTitle('q1', 'Our mission', 0)).toBe('Section 1');
    expect(plainSectionTitle('section_2', '', 1)).toBe('Section 2');
    expect(plainSectionTitle('98765432-abcd-1234-ef00-1234567890ab', '', 2)).toBe('Section 3');
    expect(plainSectionTitle('statement_of_need', { content: 'Text' }, 0)).toBe(
      'Statement of Need',
    );
    expect(plainSectionTitle('q_need', { content: 'Text' }, 0)).toBe('Need');
    expect(plainSectionTitle('q1', { title: 'Community Need', content: 'Text' }, 0)).toBe(
      'Community Need',
    );
  });

  it('builds draftChecklistModel for full and summary visibility', () => {
    const view: StencilView = { size: cardSize(1, 2), sizeClass: 'tall', visibility: 'full' };
    const input = { applications: ALL, roster: ROSTER, reads: READS };
    const full = draftChecklistModel(input, { applicationId: 'writing' }, view, NOW);
    expect(full.done).toBe(2);
    expect(full.total).toBe(3);
    expect(full.items.map((item) => [item.id, item.title, item.state])).toEqual([
      ['q1', 'Section 1', 'done'],
      ['q2', 'Section 2', 'todo'],
      ['q3', 'Section 3', 'done'],
    ]);

    const summary = draftChecklistModel(
      input,
      { applicationId: 'writing' },
      { ...view, visibility: 'summary' },
      NOW,
    );
    expect(summary).toEqual({
      done: 2,
      total: 3,
      items: [],
      zeroLine: 'No sections drafted yet.',
    });
  });
});
