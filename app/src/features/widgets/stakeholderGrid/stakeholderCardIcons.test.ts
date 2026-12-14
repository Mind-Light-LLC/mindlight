import { describe, expect, it } from 'vitest';
import { CATALOG_ICON_MAP, iconForStakeholderCard } from './stakeholderCardIcons';

describe('stakeholderCardIcons', () => {
  it('returns mapped override icon for known card keys and falls back to room icon', () => {
    expect(iconForStakeholderCard('cash-position', 'Layers')).toBe(CATALOG_ICON_MAP.DollarSign);
    expect(iconForStakeholderCard('unknown-card-key', 'Calendar')).toBe(CATALOG_ICON_MAP.Calendar);
  });
});
