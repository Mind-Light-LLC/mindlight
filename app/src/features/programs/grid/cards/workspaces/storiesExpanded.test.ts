import { describe, expect, it } from 'vitest';
import { programsPageFixture } from '../../data/programsPageFixture';
import { buildStoriesExpandedModel } from './storiesExpanded';

describe('storiesExpanded', () => {
  it('builds a media-gallery model from programs and artifacts', () => {
    const model = buildStoriesExpandedModel({
      data: programsPageFixture(),
      artifacts: [],
      selectedProgramId: '',
      filterView: 'all',
      visibility: 'full',
      loadingArtifacts: false,
      busyId: null,
      feedback: null,
      handlers: {},
    });
    expect(model.zeroLine).toBeTruthy();
  });
});
