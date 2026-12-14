import { describe, expect, it } from 'vitest';
import type { PeopleServed } from '../../../hooks/usePeopleServed';
import { readOf } from '../../data/programsPageData';
import { programsPageFixture } from '../../data/programsPageFixture';
import { SERVED_MISSING, peopleFace, peopleFigureModel } from './peopleFace';

const page = programsPageFixture();
const served = (peopleServed: PeopleServed | null) => ({ ...page, peopleServed });

describe('peopleFace', () => {
  it('waits on programs, says when they could not load, and says when there are none', () => {
    const programs = (read: ReturnType<typeof readOf>) => ({
      ...page,
      reads: { ...page.reads, programs: read },
    });
    expect(peopleFace(programs(readOf(true, null)), '1x1')).toEqual({ state: 'loading' });
    expect(peopleFace(programs(readOf(false, 'down')), '1x1')).toEqual({
      state: 'failed',
      sentence: 'Could not load your programs.',
    });
    expect(peopleFace({ ...page, programs: [] }, '1x1')).toEqual({
      state: 'empty',
      sentence: 'No programs yet, so nobody has been served.',
    });
  });

  it('shows the people served in the last 30 days, saying which window it counts', () => {
    expect(page.peopleServed).toEqual({ active_people: 57, enrollments: 63, service_events: 140 });
    expect(peopleFace(page, '1x1')).toEqual({
      state: 'ready',
      figure: { value: 57, unit: 'people' },
      line: 'Served in the last 30 days.',
    });
    expect(peopleFace(page, 'wide')).toMatchObject({
      line: 'Served in the last 30 days, with 63 enrollments and 140 services recorded.',
    });
    const one = served({ active_people: 1, enrollments: 1, service_events: 1 });
    expect(peopleFace(one, 'wide')).toEqual({
      state: 'ready',
      figure: { value: 1, unit: 'person' },
      line: 'Served in the last 30 days, with 1 enrollment and 1 service recorded.',
    });
  });

  it('shows no number until the count arrives, or when it is not a count', () => {
    const missing = { state: 'ready', figure: null, line: SERVED_MISSING };
    expect(peopleFace(served(null), 'wide')).toEqual(missing);
    const broken = { active_people: Number.NaN, enrollments: 2, service_events: 3 };
    expect(peopleFace(served(broken), '1x1')).toEqual(missing);
    expect(peopleFace(served({ ...broken, active_people: -1 }), '1x1')).toEqual(missing);
  });

  it('says nobody was served when the window holds no one', () => {
    expect(
      peopleFace(served({ active_people: 0, enrollments: 0, service_events: 0 }), 'wide'),
    ).toEqual({ state: 'empty', sentence: 'No one served in the last 30 days.' });
  });
});

describe('peopleFigureModel', () => {
  it('maps ready counts, missing counts, and non-ready reads to a FigureModel', () => {
    expect(peopleFigureModel(page, { sizeClass: '1x1' })).toEqual({
      value: { display: '57', unit: 'people', zero: false },
      status: { label: 'Last 30 days', tone: 'ok' },
      line: 'Served in the last 30 days.',
    });
    expect(peopleFigureModel(served(null), { sizeClass: 'wide' })).toEqual({
      value: { display: 'Count pending' },
      status: { label: 'Last 30 days', tone: 'ok' },
      line: SERVED_MISSING,
    });
    expect(peopleFigureModel({ ...page, programs: [] }, { sizeClass: '1x1' })).toEqual({
      value: { display: '0', unit: 'people', zero: true },
      line: SERVED_MISSING,
    });
  });
});
