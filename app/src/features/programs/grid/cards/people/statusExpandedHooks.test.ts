import { describe, expect, it } from 'vitest';
import { useIntakeExpanded, useWaitlistExpanded } from './statusExpandedHooks';

describe('statusExpandedHooks', () => {
  it('exports waitlist and intake expanded stencil hooks', () => {
    expect(typeof useWaitlistExpanded).toBe('function');
    expect(typeof useIntakeExpanded).toBe('function');
  });
});
