import { describe, expect, it } from 'vitest';
import { REHOMED_PANELS } from './SettingsView';
import { isOrgSettingsAdminOnlyPanel } from './orgSettingsPanels';
import { SETTINGS_NAV_GROUPS } from './shell/settingsNavModel';

/**
 * A `settings:<panel>` deep link is a contract with everything that holds one.
 * A panel that leaves Settings must forward, never fall through to the home.
 */
describe('REHOMED_PANELS', () => {
  it('forwards the retired Export & reports and Reports links to the Report Studio', () => {
    expect(REHOMED_PANELS['export-reports']).toBe('financials:reports');
    expect(REHOMED_PANELS['reports']).toBe('financials:reports');
  });

  it('forwards public profile and giving links to the Giving Map composer', () => {
    expect(REHOMED_PANELS['public-profile']).toBe('discovery-map:public-profile');
    expect(REHOMED_PANELS['giving']).toBe('discovery-map:public-profile');
  });

  it('aliases folded settings panels to their parent panel', () => {
    expect(REHOMED_PANELS['delete-account']).toBe('security');
    expect(REHOMED_PANELS['notifications']).toBe('org-profile');
    expect(REHOMED_PANELS['report-standards']).toBe('organization-profile');
    expect(REHOMED_PANELS['export']).toBe('organization-profile');
    expect(REHOMED_PANELS['data-export']).toBe('organization-profile');
    expect(REHOMED_PANELS['agents-ai']).toBe('phil-ai');
    expect(REHOMED_PANELS['skills']).toBe('phil-ai');
    expect(REHOMED_PANELS['integrations']).toBe('vault');
    expect(REHOMED_PANELS['scene']).toBe('org-profile');
  });

  it('never keeps a folded or retired settings panel in the rail without a jump target', () => {
    const inPageRailPanels = SETTINGS_NAV_GROUPS.flatMap((group) =>
      group.items.filter((i) => !i.jumpsToTab).map((i) => i.panel),
    );
    for (const panel of Object.keys(REHOMED_PANELS)) {
      expect(inPageRailPanels, panel).not.toContain(panel);
    }
  });

  it('does not gate rehomed links or personal Security as admin-only', () => {
    expect(isOrgSettingsAdminOnlyPanel('export-reports')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('reports')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('delete-account')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('notifications')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('public-profile')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('giving')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('agents-ai')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('skills')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('integrations')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('security')).toBe(false);
    expect(isOrgSettingsAdminOnlyPanel('scene')).toBe(false);
  });
});

describe('Settings rail: You, Organization, and Workspace groups', () => {
  it('places My profile under You, the five core items under Organization, and Phil and Help under Workspace', () => {
    const youGroup = SETTINGS_NAV_GROUPS.find((group) => group.label === 'You');
    expect(youGroup?.items.map((item) => item.panel)).toEqual(['org-profile']);
    expect(youGroup?.items.map((item) => item.label)).toEqual(['My profile']);

    const orgGroup = SETTINGS_NAV_GROUPS.find((group) => group.label === 'Organization');
    expect(orgGroup?.items.map((item) => item.panel)).toEqual([
      'organization-profile',
      'team-permissions',
      'vault',
      'billing',
      'security',
    ]);
    expect(orgGroup?.items.map((item) => item.label)).toEqual([
      'Organization',
      'Team',
      'Vault',
      'Billing',
      'Security',
    ]);

    const workspaceGroup = SETTINGS_NAV_GROUPS.find((group) => group.label === 'Workspace');
    expect(workspaceGroup?.items.map((item) => item.panel)).toEqual(['phil-ai', 'support']);
    expect(workspaceGroup?.items.map((item) => item.label)).toEqual(['Phil', 'Help']);
  });
});
