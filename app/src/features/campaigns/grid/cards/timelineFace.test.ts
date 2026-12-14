import { describe, expect, it } from 'vitest';
import type { StencilView } from '@features/widgets';
import { campaignsPageFixture } from '../data/campaignsPageData';
import { PHASE_MISSING } from './faceModel';
import { NO_DATES, timelineChecklistModel, timelineFace } from './timelineFace';

const FULL_VIEW: StencilView = {
  size: { colSpan: 4, rowSpan: 1 },
  sizeClass: 'wide',
  visibility: 'full',
};
const SUMMARY_VIEW: StencilView = { ...FULL_VIEW, visibility: 'summary' };

const NOW = new Date('2026-11-16T20:00:00Z');
const page = campaignsPageFixture();
const [winter, stage] = page.campaigns;
const phasesOf = (face: ReturnType<typeof timelineFace>, key: 'id' | 'state') =>
  face.state === 'ready' ? face.phases.map((phase) => phase[key]).join(' ') : '';

describe('timelineFace', () => {
  it('lists the phases of the plan, marks none current, and says which month it is', () => {
    const face = timelineFace(page, NOW);
    expect(face).toMatchObject({
      state: 'ready',
      campaignId: 'camp-stage',
      currentPhaseId: null,
      phaseLine: PHASE_MISSING,
      span: { month: 10, months: 30 },
      spanLine: 'Month 10 of 30.',
    });
    expect(phasesOf(face, 'id')).toBe(
      'pre-planning feasibility planning quiet kickoff public post',
    );
    expect(phasesOf(face, 'state')).toBe('unknown unknown unknown unknown unknown unknown unknown');
    const quiet = { id: 'quiet', name: 'Quiet Phase', duration: '6-12 months', state: 'unknown' };
    expect(face.state === 'ready' && face.phases[3]).toEqual(quiet);
  });

  it('marks the phases before, at and after the current one once the record holds it', () => {
    const face = timelineFace(campaignsPageFixture({ phaseId: 'quiet' }), NOW);
    expect(face).toMatchObject({ currentPhaseId: 'quiet', phaseLine: 'Now in Quiet Phase.' });
    expect(phasesOf(face, 'state')).toBe('done done done current upcoming upcoming upcoming');
    const stray = timelineFace(campaignsPageFixture({ phaseId: 'not-a-phase' }), NOW);
    expect(stray).toMatchObject({ currentPhaseId: null, phaseLine: PHASE_MISSING });
  });

  it.each([
    ['before it starts', stage, '2026-01-31T12:00:00Z', 'Not started yet.'],
    ['after it ends', stage, '2028-08-01T00:00:00Z', 'Past its end date.'],
    ['with no dates set', winter, NOW.toISOString(), NO_DATES],
    ['with dates out of order', { ...stage, endDate: '2025-01-01' }, NOW.toISOString(), NO_DATES],
    ['with a date it cannot read', { ...stage, startDate: 'soon' }, NOW.toISOString(), NO_DATES],
  ])('gives no month %s', (_when, campaign, now, spanLine) => {
    const face = timelineFace(campaignsPageFixture({ campaign }), new Date(now));
    expect(face).toMatchObject({ state: 'ready', span: null, spanLine });
  });

  it('counts the first and the last month of the campaign, and needs a campaign', () => {
    const at = (now: string) => timelineFace(page, new Date(now));
    expect(at('2026-02-01T00:00:00Z')).toMatchObject({ span: { month: 1, months: 30 } });
    expect(at('2028-07-31T23:00:00Z')).toMatchObject({ span: { month: 30, months: 30 } });
    expect(timelineFace(campaignsPageFixture({ campaigns: [] }), NOW).state).toBe('empty');
  });
});

describe('timelineChecklistModel', () => {
  it('maps unrecorded (phaseId: null) and recorded (phaseId: quiet) phases to ChecklistModel', () => {
    const unknown = timelineChecklistModel(timelineFace(page, NOW), FULL_VIEW);
    expect(unknown.done).toBe(0);
    expect(unknown.total).toBe(7);
    expect(unknown.items).toHaveLength(7);
    expect(unknown.items[0]).toEqual({
      id: 'pre-planning',
      title: 'Pre-Campaign Planning',
      detail: '2-4 months',
      state: 'todo',
      status: { label: 'Unrecorded', tone: 'quiet' },
    });
    expect(unknown.action).toEqual({ label: 'Open timeline' });

    const quiet = timelineChecklistModel(
      timelineFace(campaignsPageFixture({ phaseId: 'quiet' }), NOW),
      FULL_VIEW,
    );
    expect(quiet.done).toBe(3);
    expect(quiet.total).toBe(7);
    expect(quiet.items[0]?.status).toEqual({ label: 'Done', tone: 'ok' });
    expect(quiet.items[0]?.state).toBe('done');
    expect(quiet.items[3]).toEqual({
      id: 'quiet',
      title: 'Quiet Phase',
      detail: '6-12 months · Month 10 of 30.',
      state: 'due',
      status: { label: 'Current', tone: 'warn' },
    });
    expect(quiet.items[4]?.status).toEqual({ label: 'Upcoming', tone: 'quiet' });
    expect(quiet.items[4]?.state).toBe('todo');
  });

  it('drops phase items at summary visibility while preserving done and total, and handles non-ready', () => {
    const summary = timelineChecklistModel(
      timelineFace(campaignsPageFixture({ phaseId: 'quiet' }), NOW),
      SUMMARY_VIEW,
    );
    expect(summary).toEqual({
      done: 3,
      total: 7,
      items: [],
      zeroLine: PHASE_MISSING,
      action: { label: 'Open timeline' },
    });

    const empty = timelineChecklistModel(
      timelineFace(campaignsPageFixture({ campaigns: [] }), NOW),
      FULL_VIEW,
    );
    expect(empty).toEqual({
      done: 0,
      total: 0,
      items: [],
      zeroLine: PHASE_MISSING,
      action: { label: 'Open timeline' },
    });
  });
});
