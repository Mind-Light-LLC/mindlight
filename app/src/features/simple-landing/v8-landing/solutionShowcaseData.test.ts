import { describe, expect, it } from 'vitest';
import { SOLUTION_SHOWCASE_HEADINGS, SOLUTION_WORKFLOW_TABS } from './solutionShowcaseData';

describe('solutionShowcaseData', () => {
  it('defines 5 Harvey-style workflow showcase tabs for every solution slug', () => {
    expect(SOLUTION_SHOWCASE_HEADINGS.nonprofits).toBeTruthy();
    expect(SOLUTION_WORKFLOW_TABS.nonprofits).toHaveLength(5);
    expect(SOLUTION_WORKFLOW_TABS.funders).toHaveLength(5);
    expect(SOLUTION_WORKFLOW_TABS.communities).toHaveLength(5);
  });
});
