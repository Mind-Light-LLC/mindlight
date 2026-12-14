import { describe, expect, it } from 'vitest';
import {
  inputFieldStyle,
  portalActionBtnStyle,
  primaryGreenBtnStyle,
  receiptBannerStyle,
  secondaryActionBtnStyle,
  segmentedGroupStyle,
  segmentedPillStyle,
  statGridStyle,
  statTileStyle,
  workbenchCardStyle,
  workbenchEyebrowStyle,
  workbenchHeaderRowStyle,
  workbenchRowStyle,
  workbenchSubStyle,
  workbenchTitleStyle,
} from './financeWorkbenchStyles';

describe('financeWorkbenchStyles', () => {
  it('uses Finance green #22c55e and semantic --ml-color-* tokens for Morning and Evening contrast', () => {
    expect(workbenchCardStyle.background).toBe('var(--ml-color-bg-surface)');
    expect(workbenchTitleStyle.color).toBe('var(--ml-color-text-primary)');
    expect(workbenchSubStyle.color).toBe('var(--ml-color-text-muted)');
    expect(String(workbenchEyebrowStyle.color)).toContain('#22c55e');
    expect(primaryGreenBtnStyle.background).toBe('#22c55e');
    expect(primaryGreenBtnStyle.color).toBe('#052e16');
    expect(secondaryActionBtnStyle.color).toBe('var(--ml-color-text-primary)');
    expect(String(portalActionBtnStyle.border)).toContain('#22c55e');
    expect(receiptBannerStyle.color).toBe('var(--ml-color-text-primary)');
    expect(workbenchHeaderRowStyle.display).toBe('flex');
    expect(segmentedGroupStyle.display).toBe('inline-flex');
    expect(workbenchRowStyle.display).toBe('flex');
    expect(statGridStyle.display).toBe('grid');
    expect(statTileStyle.display).toBe('flex');
    expect(inputFieldStyle.color).toBe('var(--ml-color-text-primary)');
  });

  it('distinguishes active and inactive segmented pill states', () => {
    const active = segmentedPillStyle(true);
    const inactive = segmentedPillStyle(false);
    expect(active.fontWeight).toBe(700);
    expect(String(active.border)).toContain('#22c55e');
    expect(inactive.fontWeight).toBe(600);
    expect(inactive.background).toBe('transparent');
  });
});
