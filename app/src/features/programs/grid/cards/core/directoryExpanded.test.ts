import { describe, expect, it } from 'vitest';
import { programsPageFixture } from '../../data/programsPageFixture';
import { buildDirectoryExpandedModel } from './directoryExpanded';

describe('directoryExpanded', () => {
  it('builds a media-gallery model from programs data', () => {
    const model = buildDirectoryExpandedModel({
      data: programsPageFixture(),
      visibility: 'full',
      lens: 'all',
      canManage: true,
      atProgramLimit: false,
      busyId: null,
      feedback: null,
      handlers: {},
    });
    expect(Array.isArray(model.items)).toBe(true);
    expect(model.zeroLine).toBeTruthy();
  });
});
