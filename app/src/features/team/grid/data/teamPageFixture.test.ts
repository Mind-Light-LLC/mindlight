import { describe, expect, it } from 'vitest';
import { readOf } from './teamPageData';
import { teamPageFixture } from './teamPageFixture';

describe('teamPageFixture', () => {
  it('is a whole page with every read ready', () => {
    const page = teamPageFixture();
    expect(Object.values(page.reads).map((read) => read.state)).toEqual([
      'ready',
      'ready',
      'ready',
      'ready',
    ]);
    expect(page.board?.workItems).toHaveLength(3);
    expect(page.routing?.routes).toHaveLength(8);
    expect(page.orgFacts).toHaveLength(2);
    expect(page.fieldReports).toHaveLength(2);
    expect(page.orgRecordVisible).toBe(true);
    expect(page.fieldReportsEnabled).toBe(true);
    expect(page.retry()).toBeUndefined();
  });

  it('takes overrides and hands out a fresh copy every call', () => {
    const failed = readOf(false, 'Network down');
    const base = teamPageFixture();
    const page = teamPageFixture({ board: null, reads: { ...base.reads, board: failed } });
    expect(page.board).toBeNull();
    expect(page.reads.board).toBe(failed);
    base.team.pop();
    base.board?.tasks.pop();
    expect(teamPageFixture().team).toHaveLength(7);
    expect(teamPageFixture().board?.tasks).toHaveLength(2);
  });
});
