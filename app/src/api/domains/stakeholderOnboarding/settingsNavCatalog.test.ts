import { describe, expect, it } from 'vitest';
import {
  getStakeholderSettingsNavGroups,
  parseSettingsDeepLink,
  toSettingsDeepLink,
} from './settingsNavCatalog';
import { ROLE_DOOR_KINDS } from './types';

describe('settingsNavCatalog', () => {
  it('provides all 6 Settings groups inside settings:<panel> contract for every stakeholder', () => {
    const expectedTitles = [
      'Organization / Charter / CSR Profile',
      'People & Multi-Hat Memberships',
      'Channels, Slack & MCP Scopes',
      'Matching / Grant / Giving Rules',
      'Mind Light Pass & Disbursements',
      'Audit, Provenance & Privacy',
    ];
    for (const kind of ROLE_DOOR_KINDS) {
      const groups = getStakeholderSettingsNavGroups(kind);
      expect(groups.map((g) => g.groupTitle)).toEqual(expectedTitles);
      for (const group of groups) {
        for (const item of group.items) {
          expect(parseSettingsDeepLink(item.deepLink)).toBe(item.panel);
        }
      }
    }
    expect(toSettingsDeepLink('vault')).toBe('settings:vault');
    expect(parseSettingsDeepLink('settings:unknown')).toBeNull();
    expect(parseSettingsDeepLink(null)).toBeNull();
  });
});
