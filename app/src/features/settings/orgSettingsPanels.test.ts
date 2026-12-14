import { describe, expect, it } from 'vitest';
import { isOrgSettingsAdminOnlyPanel } from './orgSettingsPanels';

describe('isOrgSettingsAdminOnlyPanel', () => {
  it('marks organization-wide panels including workspace-store as admin-only', () => {
    expect(isOrgSettingsAdminOnlyPanel('organization-profile')).toBe(true);
    expect(isOrgSettingsAdminOnlyPanel('team-permissions')).toBe(true);
    expect(isOrgSettingsAdminOnlyPanel('billing')).toBe(true);
    expect(isOrgSettingsAdminOnlyPanel('workspace-store')).toBe(true);
  });

  it('allows personal, phil, help, and empty panel ids for non-admins', () => {
    expect(isOrgSettingsAdminOnlyPanel('org-profile')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('phil-ai')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('support')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel(null)).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel(undefined)).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('')).toBe(false);
  });
});
