import { describe, expect, it } from 'vitest';
import { STRESS_MONEY, STRESS_ORG_NAME, ganttLanes, pyramidTiers } from './expandedChartFixtures';

describe('expandedChartFixtures', () => {
  it('provides normal and stress Gantt lanes and pyramid tiers including narrow bars', () => {
    const stressLanes = ganttLanes(true);
    expect(stressLanes[0]?.label).toBe(STRESS_ORG_NAME);
    expect(stressLanes.some((lane) => lane.widthPct < 34)).toBe(true);
    expect(ganttLanes(false)[0]?.amountLabel).toBe('$148.4K');

    const tiers = pyramidTiers(true);
    expect(tiers.some((tier) => tier.widthPct < 34)).toBe(true);
    expect(STRESS_MONEY).toBe('$12,450,000');
  });
});
