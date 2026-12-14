import { describe, expect, it } from 'vitest';
import { lookupShowcaseMetric } from './stakeholderShowcaseMetrics';

describe('stakeholderShowcaseMetrics', () => {
  it('resolves role-specific card metrics with citations and staged actions', () => {
    const boardMetric = lookupShowcaseMetric('board', 'needs-you');
    expect(boardMetric.citationTable).toBe('governed_actions');
    expect(boardMetric.stagedAction.citations).toContain('governance:board-vote-q4');
    expect(lookupShowcaseMetric('corporate', 'unknown-card').citationTable).toBe(
      'stakeholder_custom_workspaces',
    );
  });
});
