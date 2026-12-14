import { describe, expect, it } from 'vitest';
import { SERVICE_SHOWCASE_STEPS } from './serviceShowcaseData';

describe('serviceShowcaseData', () => {
  it('lists all core nonprofit services with room indices and accent colors', () => {
    expect(SERVICE_SHOWCASE_STEPS.length).toBeGreaterThanOrEqual(8);
    expect(SERVICE_SHOWCASE_STEPS.map((s) => s.title)).toContain('Program Management');
    expect(SERVICE_SHOWCASE_STEPS.map((s) => s.title)).toContain('Program Benefits');
    expect(SERVICE_SHOWCASE_STEPS.map((s) => s.title)).toContain('Grant Writing');
    for (const step of SERVICE_SHOWCASE_STEPS) {
      expect(step.accentHex).toMatch(/^#[0-9a-f]{6}$/i);
      expect(step.accentRgb.split(',').length).toBe(3);
    }
  });
});
