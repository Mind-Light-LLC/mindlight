import { describe, expect, it } from 'vitest';
import { programsPageFixture } from '../../data/programsPageFixture';
import { buildEnrolledExpandedModel } from './enrolledExpanded';

describe('enrolledExpanded', () => {
  it('builds a donut graph-explorer model from programs data', () => {
    const model = buildEnrolledExpandedModel({
      data: programsPageFixture(),
      visibility: 'full',
      lens: 'all',
      selectedProgramId: null,
      sessionCount: 0,
      mealConnectAvailable: 0,
      mealConnectStatus: null,
      handlers: {},
    });
    expect(model.zeroLine).toBeTruthy();
  });
});
