import { describe, expect, it } from 'vitest';
import { ORG_STACK_PRESETS } from './ecosystemBentoData';
import { ORG_TASK_POOLS } from './stackConvergenceTasksData';

describe('stackConvergenceTasksData', () => {
  it('provides at least 13 staggered tasks covering both columns for every organization preset', () => {
    for (const preset of ORG_STACK_PRESETS) {
      const pool = ORG_TASK_POOLS[preset.id];
      expect(pool.length).toBeGreaterThanOrEqual(13);
      expect(pool.some((item) => item.col === 0)).toBe(true);
      expect(pool.some((item) => item.col === 1)).toBe(true);
    }
  });
});
