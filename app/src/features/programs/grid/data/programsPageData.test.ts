import { describe, expect, it } from 'vitest';
import type { FieldProposal } from '@api';
import type { ProgramFinancialsEntry } from '../../programs-view/useProgramFinancials';
import {
  cardPrograms,
  fieldReportsOf,
  financialsRead,
  readOf,
  type ProgramsRead,
} from './programsPageData';

const READY: ProgramsRead = { state: 'ready', error: null };
const LOADING: ProgramsRead = { state: 'loading', error: null };
const ENTRY: ProgramFinancialsEntry = {
  moneyIn: null,
  spend: null,
  budget: null,
  coverage: null,
  health: 'unknown',
};
const PANTRY = { id: 'p1', name: 'Pantry' };
const MENTORS = { id: 'p2', name: 'Mentors' };

describe('readOf', () => {
  it('reads loading, then ready, and a message as could not load even while loading', () => {
    expect(readOf(true, null)).toEqual(LOADING);
    expect(readOf(false, null)).toEqual(READY);
    expect(readOf(true, 'Network down')).toEqual({ state: 'failed', error: 'Network down' });
  });
});

describe('cardPrograms', () => {
  it('keeps every row with an id and a name, and drops anything a card could not name', () => {
    const rows = [PANTRY, { id: '', name: 'No id' }, { id: 'p3' }, null, 'p4', MENTORS];
    expect(cardPrograms(rows)).toEqual([PANTRY, MENTORS]);
    expect(cardPrograms(rows)[0]).toBe(PANTRY);
  });

  it('reads anything that is not a list as no rows', () => {
    expect(cardPrograms(undefined)).toEqual([]);
    expect(cardPrograms({ programs: [PANTRY] })).toEqual([]);
  });
});

describe('fieldReportsOf', () => {
  it('counts the reports and the ones that came in with a photo', () => {
    const report = (mediaUrl: string | null) => ({ evidence: { mediaUrl } }) as FieldProposal;
    const reports = [report('photo.jpg'), report(null), report('')];
    expect(fieldReportsOf(reports)).toEqual({ proposals: reports, count: 3, photographedCount: 1 });
    expect(fieldReportsOf([])).toEqual({ proposals: [], count: 0, photographedCount: 0 });
  });
});

describe('financialsRead', () => {
  const fed = [PANTRY, MENTORS];

  it('waits on programs and fails with them', () => {
    const failed = readOf(false, 'Programs down');
    expect(financialsRead(LOADING, fed, {}, false)).toEqual(LOADING);
    expect(financialsRead(failed, fed, { p1: ENTRY, p2: ENTRY }, false)).toEqual(failed);
  });

  it('is ready only once every program it was handed has its row', () => {
    const ready = readOf(false, null);
    expect(financialsRead(ready, fed, { p1: ENTRY }, false)).toEqual(LOADING);
    expect(financialsRead(ready, fed, { p1: ENTRY, p2: ENTRY }, true)).toEqual(LOADING);
    expect(financialsRead(ready, fed, { p1: ENTRY, p2: ENTRY }, false)).toEqual(READY);
    expect(financialsRead(ready, [], {}, false)).toEqual(READY);
  });
});
