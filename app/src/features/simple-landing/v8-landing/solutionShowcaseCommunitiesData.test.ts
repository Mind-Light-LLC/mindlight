import { describe, expect, it } from 'vitest';
import { COMMUNITIES_SHOWCASE_ITEMS } from './solutionShowcaseCommunitiesData';

describe('solutionShowcaseCommunitiesData', () => {
  it('defines 5 community showcase items', () => {
    expect(COMMUNITIES_SHOWCASE_ITEMS.length).toBe(5);
  });
});
