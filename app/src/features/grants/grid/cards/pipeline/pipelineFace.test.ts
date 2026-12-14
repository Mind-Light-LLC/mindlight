import { describe, expect, it } from 'vitest';
import type { EnrichedApplicationRow } from '../../../workspace-v2/hooks/usePortfolioData';
import { formatCompactAmount as usd } from '../../../workspace-v2/portfolio/statusModel';
import type { GrantsRead } from '../../data/GrantsPageDataProvider';
import { pipelineFace, pipelineStencilModel } from './pipelineFace';
import { isInProgress, moreInFullList } from './pipelineModel';

const NOW = new Date('2026-11-10T12:00:00Z');
const READY: GrantsRead = { state: 'ready', error: null };
const EVERY = { applications: READY, roster: READY, milestones: READY, library: READY };
const reads = (applications: GrantsRead = READY) => ({ ...EVERY, applications });
const app = (id: string, fields: Partial<EnrichedApplicationRow> = {}) =>
  ({
    id,
    status: 'in_progress',
    grant_opportunity: { title: `Grant ${id}`, funder_name: `Funder ${id}`, deadline: null },
    ...fields,
  }) as EnrichedApplicationRow;
type Size = '1x1' | 'wide' | 'tall' | 'large';
const face = (applications: EnrichedApplicationRow[], size: Size) =>
  pipelineFace({ applications, reads: reads() }, size, NOW);

const PIPELINE = [
  app('found', { status: 'saved', amount_requested: 150_000 }),
  app('found-too', { status: 'discovered' }),
  app('writing', { amount_requested: 200_000, reminder_date: '2026-11-22' }),
  app('drafted', { phil_drafted_at: '2026-11-01T00:00:00Z' }),
  app('approved', { approved_at: '2026-11-02T00:00:00Z', amount_requested: 0 }),
  app('sent', { status: 'submitted', amount_requested: 50_000 }),
  app('won', { status: 'awarded', amount_requested: 99_000 }),
  app('won-too', { status: 'awarded' }),
  app('lost', { status: 'declined' }),
];
// A saved match's funder maximum is not an ask, and a zero is no amount.
const ASKED = `${usd(250_000)} asked across 2 of 4 applications under way.`;

describe('pipelineFace', () => {
  it('waits for the applications read, says when it failed, and when there are none', () => {
    const at = (read: GrantsRead) => pipelineFace({ applications: [], reads: reads(read) }, 'wide');
    expect(at({ state: 'loading', error: null })).toEqual({ state: 'loading' });
    expect(at({ state: 'failed', error: 'down' })).toEqual({
      state: 'failed',
      sentence: 'Could not load your applications.',
    });
    expect(face([], 'wide')).toEqual({ state: 'empty', sentence: 'No applications yet.' });
  });

  it('counts open applications on each step, sums only amounts on record, and the wins', () => {
    const wide = face(PIPELINE, 'wide');
    expect(wide).toMatchObject({ figure: null, line: ASKED, won: 'Won 2 of 3 decided.', rows: [] });
    expect(
      wide.state === 'ready' && wide.stages.map((step) => [step.label, step.count, step.share]),
    ).toEqual([
      ['Requirements', 2, 100],
      ['Write', 1, 50],
      ['Green light', 1, 50],
      ['Submit & Export', 1, 50],
      ['Hear back', 1, 50],
    ]);
  });

  it('draws the open count one column wide, where the steps do not fit', () => {
    const figure = { value: 6, unit: 'open applications' };
    expect(face(PIPELINE, '1x1')).toMatchObject({ figure, stages: [], line: ASKED });
    expect(face(PIPELINE, 'tall')).toMatchObject({ figure, stages: [] });
  });

  it('names the applications in progress at the large size, in the lens order', () => {
    const large = face(PIPELINE, 'large');
    expect(
      large.state === 'ready' && large.rows.map((row) => [row.title, row.meta, row.when]),
    ).toEqual([
      ['Grant writing', `Write · ${usd(200_000)} asked`, '12 days left'],
      ['Grant drafted', 'Green light', 'No deadline'],
      ['Grant approved', 'Submit & Export', 'No deadline'],
    ]);
    expect(large).toMatchObject({ more: null });
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => app(id));
    expect(face(many, 'large')).toMatchObject({ more: '2 more in the full list.' });
  });

  it('says plainly when nothing is under way, or no amount is on record', () => {
    expect(face([PIPELINE[0], PIPELINE[6]], 'wide')).toMatchObject({
      line: 'Nothing is under way yet.',
      won: 'Won 1 of 1 decided.',
    });
    const unrecorded = face([app('a'), app('b', { amount_requested: null })], 'wide');
    expect(unrecorded).toMatchObject({ line: 'No amount asked is on record yet.', won: null });
    expect(face([app('a', { amount_requested: 40_000 })], 'wide')).toMatchObject({
      line: `${usd(40_000)} asked across 1 application under way.`,
    });
  });
});

describe('the shared pipeline model', () => {
  it('counts as in progress only what was started and not yet sent', () => {
    const ids = PIPELINE.filter(isInProgress).map((row) => row.id);
    expect(ids).toEqual(['writing', 'drafted', 'approved']);
    expect([moreInFullList(0), moreInFullList(3)]).toEqual([null, '3 more in the full list.']);
  });

  it('builds pipelineStencilModel with stage IDs, counts, compact ask sums, and zero state', () => {
    const model = pipelineStencilModel({ applications: PIPELINE, reads: reads() }, NOW);
    expect(model.stages).toEqual([
      { id: 'requirements', label: 'Requirements', count: 2, amount: usd(150_000) },
      { id: 'write', label: 'Write', count: 1, amount: usd(200_000) },
      { id: 'green-light', label: 'Green light', count: 1, amount: undefined },
      { id: 'submit-export', label: 'Submit & Export', count: 1, amount: undefined },
      { id: 'hear-back', label: 'Hear back', count: 1, amount: usd(50_000) },
    ]);
    expect(model.line).toBe(`${ASKED} Won 2 of 3 decided.`);
    expect(model.action).toEqual({ label: 'Open pipeline' });

    const decidedOnly = pipelineStencilModel(
      { applications: [app('won', { status: 'awarded' })], reads: reads() },
      NOW,
    );
    expect(decidedOnly.stages.every((stage) => stage.count === 0)).toBe(true);
    expect(decidedOnly.zeroLine).toBe('No open applications right now.');
  });
});
