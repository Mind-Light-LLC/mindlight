import { describe, expect, it } from 'vitest';
import { NARROW_BAR_PCT, outsideBarLabel } from './v8BarLabels';

describe('outsideBarLabel', () => {
  it('returns null when the bar meets or exceeds the narrow threshold', () => {
    expect(outsideBarLabel(10, NARROW_BAR_PCT)).toBeNull();
    expect(outsideBarLabel(0, 50)).toBeNull();
  });

  it('places narrow bar labels on the right when room remains, else on the left', () => {
    expect(outsideBarLabel(20, 10)).toEqual({
      side: 'right',
      style: { left: 'calc(30.00% + 6px)' },
    });
    expect(outsideBarLabel(82, 12)).toEqual({
      side: 'left',
      style: { right: 'calc(18.00% + 6px)' },
    });
  });
});
