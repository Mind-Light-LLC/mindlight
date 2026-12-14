import { describe, expect, it } from 'vitest';
import { EXPANDED_STENCIL_KINDS } from './expandedTypes';
import { STRESS_ORG_NAME, expandedFixtures } from './expandedStencilFixtures';

describe('expandedStencilFixtures', () => {
  it('builds a valid model for every expanded stencil kind in normal and stress modes', () => {
    const normal = expandedFixtures(false);
    const stress = expandedFixtures(true);
    for (const kind of EXPANDED_STENCIL_KINDS) {
      expect(normal[kind]).toBeDefined();
      expect(stress[kind]).toBeDefined();
    }
    expect(stress['action-queue'].rows[0]?.primary).toBe(STRESS_ORG_NAME);
  });
});
