import { describe, expect, it } from 'vitest';
import { SETTINGS_NAV_GROUPS } from './index';
import {
  defaultSettingsPanelForStakeholder,
  getSettingsNavGroupsForStakeholder,
  isStakeholderSettingsPanelAdminOnly,
} from './settingsNavModel';

describe('settingsNavModel', () => {
  it('resolves nonprofit and stakeholder settings navigation groups and admin guards', () => {
    expect(SETTINGS_NAV_GROUPS.length).toBeGreaterThan(0);
    expect(getSettingsNavGroupsForStakeholder('nonprofit')).toEqual(SETTINGS_NAV_GROUPS);
    const corp = getSettingsNavGroupsForStakeholder('corporate');
    expect(corp).toHaveLength(7);
    expect(defaultSettingsPanelForStakeholder('nonprofit')).toBe('org-profile');
    expect(defaultSettingsPanelForStakeholder('corporate').length).toBeGreaterThan(0);
    expect(isStakeholderSettingsPanelAdminOnly('nonprofit', 'billing')).toBe(false);
    expect(typeof isStakeholderSettingsPanelAdminOnly('corporate', corp[0].items[0].panel)).toBe(
      'boolean',
    );
  });
});
