import { describe, expect, it, vi } from 'vitest';
import type { AuditEvent, PhilGrantPlaybookRow } from '@api';
import { cardSize, type StencilView } from '@features/widgets';
import type { AnswerLibraryEntry } from '../../../workspace-v2/portfolio/answerLibraryModel';
import type { EnrichedApplicationRow } from '../../../workspace-v2/portfolio/applicationDisplay';
import type {
  GrantsAnswerLibrary,
  GrantsPageReads,
  GrantsRead,
} from '../../data/GrantsPageDataProvider';
import {
  auditFace,
  auditModel,
  cardStateOf,
  eventTypeLabel,
  libraryFace,
  libraryModel,
  playbooksFace,
  playbooksModel,
} from './faceModels';

const NOW = new Date('2026-11-10T12:00:00Z');
const READY: GrantsRead = { state: 'ready', error: null };

function reads(library: GrantsRead = READY): GrantsPageReads {
  return { applications: READY, roster: READY, milestones: READY, library };
}

function answer(id: string, fields: Partial<AnswerLibraryEntry> = {}): AnswerLibraryEntry {
  return {
    id,
    label: `Answer ${id}`,
    text: 'Grounded answer text.',
    supersededAt: null,
    supersedeKind: null,
    updatedAt: '2026-10-15T00:00:00Z',
    wordCount: 120,
    ...fields,
  };
}

function playbook(id: string, version = 1, title = `Guide ${id}`): PhilGrantPlaybookRow {
  return {
    id,
    slug: id,
    version,
    title,
    body: 'Guidance text.',
    is_active: true,
    created_by: null,
    created_at: '2026-09-01T00:00:00Z',
    updated_at: '2026-09-01T00:00:00Z',
  };
}

function auditEvent(id: string, fields: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id,
    applicationId: 'app-city-2026',
    eventType: 'approval',
    summary: 'Executive sign-off recorded.',
    actorId: 'actor-1',
    detail: null,
    orderIndex: 0,
    createdAt: '2026-11-02T14:00:00Z',
    ...fields,
  };
}

function app(id: string, title: string): EnrichedApplicationRow {
  return {
    id,
    status: 'in_progress',
    grant_opportunity: { title, funder_name: 'City Fund', deadline: null },
  } as EnrichedApplicationRow;
}

const libraryInput = (library: GrantsAnswerLibrary, state: GrantsRead = READY) => ({
  library,
  reads: reads(state),
});

describe('cardStateOf', () => {
  it('maps loading, failed with retry, empty, and ready onto the frame contract', () => {
    const retry = vi.fn();
    expect(cardStateOf({ state: 'loading' }, retry)).toEqual({ status: 'loading' });
    const failed = cardStateOf({ state: 'failed', sentence: 'Failed.' }, retry);
    expect(failed.status).toBe('error');
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
    const open = vi.fn();
    const door = { title: 'Nothing yet', action: { label: 'Open it', onClick: open } };
    expect(cardStateOf({ state: 'empty', sentence: 'Nothing yet.' }, retry, door)).toEqual({
      status: 'empty',
      title: 'Nothing yet',
      message: 'Nothing yet.',
      action: door.action,
    });
    expect(
      cardStateOf(
        libraryFace(libraryInput({ current: [answer('a')], history: [] }), 'large', NOW),
        retry,
      ),
    ).toEqual({ status: 'ready' });
  });
});

describe('libraryFace', () => {
  it('reports loading, failed, and empty without inventing counts', () => {
    expect(
      libraryFace(
        libraryInput({ current: [], history: [] }, { state: 'loading', error: null }),
        'large',
        NOW,
      ),
    ).toEqual({ state: 'loading' });
    expect(
      libraryFace(
        libraryInput({ current: [], history: [] }, { state: 'failed', error: 'down' }),
        'large',
        NOW,
      ),
    ).toEqual({ state: 'failed', sentence: 'Could not load your Answer Library.' });
    expect(libraryFace(libraryInput({ current: [], history: [] }), 'large', NOW)).toEqual({
      state: 'empty',
      sentence: 'No saved answers yet. Upload a past application or approve an answer to start.',
    });
  });

  it('shows zero current answers when only retired answers remain on record', () => {
    const retired = answer('old', {
      supersededAt: '2026-08-01T00:00:00Z',
      supersedeKind: 'abandoned',
    });
    expect(libraryFace(libraryInput({ current: [], history: [retired] }), 'large', NOW)).toEqual({
      state: 'ready',
      figure: { value: 0, unit: 'current answers' },
      line: '1 retired answer on record.',
      needsPerson: false,
      rows: [],
      more: null,
      note: 'Turn on retired answers inside to review or restore them.',
    });
  });

  it('scales rows by card size, flags stale entries past 6 months, and counts left-out rows', () => {
    const entries = [
      answer('a', { wordCount: 1, reuseCount: 3, updatedAt: '2026-10-20T00:00:00Z' }),
      answer('b', { updatedAt: '2026-03-01T00:00:00Z', reuseCount: 2 }),
      answer('c', { wordCount: 0, updatedAt: null, stale: true }),
      answer('d', { updatedAt: '2026-09-10T00:00:00Z' }),
      answer('e', { updatedAt: '2026-09-01T00:00:00Z' }),
    ];
    const lib = { current: entries, history: [] };

    expect(libraryFace(libraryInput(lib), '1x1', NOW)).toMatchObject({
      state: 'ready',
      figure: { value: 5, unit: 'answers' },
      line: '2 older than 6 months; 3 recent.',
      needsPerson: true,
      rows: [],
      more: null,
      note: 'Reuse counts appear only where an application recorded reuse.',
    });

    const wide = libraryFace(libraryInput(lib), 'wide', NOW);
    expect(wide.state === 'ready' && wide.rows).toEqual([
      { id: 'a', label: 'Answer a', meta: '1 word · Oct 20, 2026', tag: 'Reused 3x', stale: false },
      { id: 'b', label: 'Answer b', meta: '120 words · Mar 1, 2026', tag: 'Stale', stale: true },
    ]);
    expect(wide).toMatchObject({ more: '3 more answers in the full list.' });

    const tall = libraryFace(libraryInput(lib), 'tall', NOW);
    expect(tall.state === 'ready' && tall.rows).toHaveLength(3);
    expect(tall.state === 'ready' && tall.rows[2]).toEqual({
      id: 'c',
      label: 'Answer c',
      meta: null,
      tag: 'Stale',
      stale: true,
    });

    const large = libraryFace(libraryInput(lib), 'large', NOW);
    expect(large.state === 'ready' && large.rows).toHaveLength(4);
    expect(large).toMatchObject({ more: '1 more answer in the full list.' });
  });

  it('distinguishes all-stale, retired-accompanied, and fully-recorded reuse notes', () => {
    const staleOne = [answer('s1', { updatedAt: '2025-12-01T00:00:00Z', reuseCount: 1 })];
    expect(
      libraryFace(libraryInput({ current: staleOne, history: [] }), 'wide', NOW),
    ).toMatchObject({
      figure: { value: 1, unit: 'answer' },
      line: 'Older than 6 months. Check it before reuse.',
      needsPerson: true,
      note: 'Reused 1 time across recorded applications.',
    });

    const staleMany = [
      answer('s1', { updatedAt: '2025-12-01T00:00:00Z', reuseCount: 2 }),
      answer('s2', { updatedAt: '2025-11-01T00:00:00Z', reuseCount: 3 }),
    ];
    expect(
      libraryFace(libraryInput({ current: staleMany, history: [] }), 'wide', NOW),
    ).toMatchObject({
      line: 'All older than 6 months. Check before reuse.',
      note: 'Reused 5 times across recorded applications.',
    });

    const freshWithRetired = {
      current: [answer('f1'), answer('f2')],
      history: [answer('r1', { supersededAt: '2026-08-01T00:00:00Z', supersedeKind: 'abandoned' })],
    };
    expect(libraryFace(libraryInput(freshWithRetired), 'wide', NOW)).toMatchObject({
      line: 'All updated within 6 months · 1 retired.',
      needsPerson: false,
    });

    expect(
      libraryFace(libraryInput({ current: [answer('f1')], history: [] }), 'wide', NOW),
    ).toMatchObject({
      line: 'Updated within 6 months, ready to reuse.',
    });
  });
});

describe('playbooksFace and auditFace', () => {
  it('models loading, failed, empty, single, and multi-guide playbooks', () => {
    expect(playbooksFace({ state: 'loading', playbooks: [] })).toEqual({ state: 'loading' });
    expect(playbooksFace({ state: 'failed', playbooks: [] })).toEqual({
      state: 'failed',
      sentence: 'Could not load the Grant Guide.',
    });
    expect(playbooksFace({ state: 'ready', playbooks: [] })).toEqual({
      state: 'empty',
      sentence: 'No grant guidance is published yet.',
    });
    expect(
      playbooksFace({ state: 'ready', playbooks: [playbook('gw', 2, 'Community Grants')] }),
    ).toEqual({
      state: 'ready',
      figure: { value: 1, unit: 'guide' },
      line: 'Community Grants · v2',
      note: 'Standing rules and funder playbooks Phil follows.',
    });
    expect(
      playbooksFace({
        state: 'ready',
        playbooks: [playbook('gw', 3, 'Community Grants'), playbook('fed', 1, 'Federal Grants')],
      }),
    ).toMatchObject({
      figure: { value: 2, unit: 'guides' },
      line: 'Active: Community Grants · v3',
    });
  });

  it('models loading, failed, empty, matched, and short-id fallback audit events', () => {
    expect(auditFace({ state: 'loading', events: [], applications: [] })).toEqual({
      state: 'loading',
    });
    expect(auditFace({ state: 'failed', events: [], applications: [] })).toEqual({
      state: 'failed',
      sentence: 'Could not load the audit log.',
    });
    expect(auditFace({ state: 'ready', events: [], applications: [] })).toEqual({
      state: 'empty',
      sentence: 'No grant audit events on record yet.',
    });

    const apps = [app('app-city-2026', 'Youth Arts Grant')];
    expect(auditFace({ state: 'ready', events: [auditEvent('e1')], applications: apps })).toEqual({
      state: 'ready',
      figure: { value: 1, unit: 'event' },
      line: 'Latest: Approval on Youth Arts Grant.',
      note: 'Recorded Nov 2, 2026, append-only.',
    });

    const unlinked = [
      auditEvent('e2', { applicationId: '98765432-abcd', eventType: 'ingestion', createdAt: '' }),
      auditEvent('e1'),
    ];
    expect(auditFace({ state: 'ready', events: unlinked, applications: apps })).toEqual({
      state: 'ready',
      figure: { value: 2, unit: 'events' },
      line: 'Latest: Ingestion on Unlisted grant application.',
      note: 'Append-only record across all applications.',
    });
    expect(eventTypeLabel('custom_unknown_event')).toBe('Grant update');
  });
});

describe('libraryModel, playbooksModel, and auditModel', () => {
  const full1x1: StencilView = { size: cardSize(1, 1), sizeClass: '1x1', visibility: 'full' };
  const summary1x1: StencilView = { ...full1x1, visibility: 'summary' };

  it('builds libraryModel for current, stale, and retired-only states', () => {
    const stale = [answer('s1', { updatedAt: '2025-12-01T00:00:00Z' })];
    expect(libraryModel(libraryInput({ current: stale, history: [] }), NOW)).toEqual({
      value: { display: '1', unit: 'answer' },
      status: { label: 'Check before reuse', tone: 'warn' },
      line: 'Older than 6 months. Check it before reuse.',
      action: { label: 'Open library' },
    });

    const retiredOnly = [answer('r1', { supersededAt: '2026-08-01T00:00:00Z' })];
    expect(libraryModel(libraryInput({ current: [], history: retiredOnly }), NOW)).toEqual({
      value: { display: '0', unit: 'current answers', zero: true },
      status: { label: 'Retired only', tone: 'quiet' },
      line: '1 retired answer on record.',
      action: { label: 'Open library' },
    });
  });

  it('redacts playbook titles at summary visibility on playbooksModel', () => {
    const input = { state: 'ready' as const, playbooks: [playbook('gw', 2, 'Community Grants')] };
    expect(playbooksModel(input, full1x1)).toEqual({
      value: { display: '1', unit: 'guide' },
      status: { label: 'On record', tone: 'ok' },
      line: 'Community Grants · v2',
    });
    expect(playbooksModel(input, summary1x1)).toEqual({
      value: { display: '1', unit: 'guide' },
      status: { label: 'On record', tone: 'ok' },
      line: 'Standing rules and funder playbooks on record.',
    });
  });

  it('builds auditModel with plain names at full and preserves entry count at summary', () => {
    const apps = [app('app-city-2026', 'Youth Arts Grant')];
    const events = [
      auditEvent('e1'),
      auditEvent('e2', {
        applicationId: '98765432-abcd',
        eventType: 'unknown_code' as AuditEvent['eventType'],
        createdAt: '',
        summary: '',
      }),
    ];
    const full = auditModel({ state: 'ready', events, applications: apps }, full1x1);
    expect(full.entries).toEqual([
      {
        id: 'e1',
        title: 'Approval on Youth Arts Grant',
        detail: 'Executive sign-off recorded.',
        at: '2026-11-02T14:00:00Z',
        when: 'Nov 2, 2026',
      },
      {
        id: 'e2',
        title: 'Grant update on Unlisted grant application',
        detail: undefined,
        at: '1970-01-01T00:00:00Z',
        when: 'Recorded',
      },
    ]);

    const summary = auditModel({ state: 'ready', events, applications: apps }, summary1x1);
    expect(summary.entries).toHaveLength(2);
    expect(summary.entries.every((e) => e.title === '' && e.when === '')).toBe(true);
  });
});
