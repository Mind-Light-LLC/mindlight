import { describe, expect, it } from 'vitest';
import { readOf } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { reportsFigureModel } from './reportsFace';

describe('reportsFigureModel', () => {
  it('maps ready award counts and non-ready reads to a FigureModel', () => {
    const base = programsPageFixture();
    expect(
      reportsFigureModel({ programs: readOf(true, null) }, { state: 'ready', awards: [] }),
    ).toEqual({
      value: { display: '0', unit: 'awards', zero: true },
      status: { label: 'Per award notice', tone: 'quiet' },
      line: 'Report dates live in each award notice and are not linked to programs.',
    });

    expect(
      reportsFigureModel(base.reads, {
        state: 'ready',
        awards: [{ id: 'a-1', title: 'CalFood', funder: 'CDSS', awardedAmount: 50000 }],
      }),
    ).toEqual({
      value: { display: '1', unit: 'award', zero: false },
      status: { label: 'Per award notice', tone: 'quiet' },
      line: 'Report dates live in each award notice and are not linked to programs.',
    });
  });
});
