import { describe, expect, it, vi } from 'vitest';
import { cardSize, type StencilView } from '@features/widgets';
import { opportunitiesSetupModel } from './opportunitiesFace';

const oneView: StencilView = {
  size: cardSize(1, 1),
  sizeClass: '1x1',
  visibility: 'full',
};

describe('opportunitiesFace', () => {
  it('builds a setup model with Open shifts title and Post a shift start action', () => {
    const run = vi.fn();
    const model = opportunitiesSetupModel(oneView, run);
    expect(model.title).toBe('Open shifts');
    expect(model.start.label).toBe('Post a shift');
    expect(model.message).toContain('Open to post a shift or share your link.');
    model.start.run();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('appends Totals only at summary visibility', () => {
    const model = opportunitiesSetupModel({ ...oneView, visibility: 'summary' }, vi.fn());
    expect(model.message).toContain('Totals only.');
  });
});
