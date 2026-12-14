import { describe, expect, it } from 'vitest';
import { filterPortfolioEntries } from './portfolioExpanded';

describe('portfolioExpanded', () => {
  it('filters portfolio entries cleanly for all lens', () => {
    expect(filterPortfolioEntries([], 'all')).toEqual([]);
  });
});
