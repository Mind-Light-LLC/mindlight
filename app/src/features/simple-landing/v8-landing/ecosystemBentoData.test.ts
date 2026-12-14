import { describe, expect, it } from 'vitest';
import { ECOSYSTEM_INTEGRATIONS } from './ecosystemBentoData';

describe('ECOSYSTEM_INTEGRATIONS', () => {
  it('defines all fifteen core integrations with sync posture, rationale, and orbital coordinates', () => {
    expect(ECOSYSTEM_INTEGRATIONS).toHaveLength(15);
    for (const item of ECOSYSTEM_INTEGRATIONS) {
      expect(item.name.length).toBeGreaterThan(2);
      expect(item.why.length).toBeGreaterThan(20);
      expect(item.xPct).toBeGreaterThan(0);
      expect(item.yPct).toBeGreaterThan(0);
    }
  });
});
