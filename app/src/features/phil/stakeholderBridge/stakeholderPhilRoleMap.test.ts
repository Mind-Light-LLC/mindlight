import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_PRINCIPAL_KINDS } from '@api';
import {
  STAKEHOLDER_PHIL_COPY,
  getStakeholderPillPlaceholder,
  getStakeholderStarterPrompts,
  mapPrincipalToPhilRole,
  pillBarPlaceholder,
} from '@features/phil';

describe('stakeholderPhilRoleMap', () => {
  it('maps all 6 StakeholderPrincipalKind values to PhilStakeholderRole literals and <=80-char placeholders', () => {
    expect(mapPrincipalToPhilRole('nonprofit', 'owner')).toBe('ed_admin');
    expect(mapPrincipalToPhilRole('nonprofit', 'member')).toBe('staff_dev');
    expect(mapPrincipalToPhilRole('board', 'observer')).toBe('board_read');
    expect(mapPrincipalToPhilRole('foundation', 'admin')).toBe('funder_verified');
    expect(mapPrincipalToPhilRole('corporate', 'approver')).toBe('funder_verified');
    expect(mapPrincipalToPhilRole('corporate', 'member')).toBe('volunteer_self');
    expect(mapPrincipalToPhilRole('donor', 'owner')).toBe('donor_self');
    expect(mapPrincipalToPhilRole('beneficiary', 'member')).toBe('volunteer_self');

    for (const kind of STAKEHOLDER_PRINCIPAL_KINDS) {
      const placeholder = getStakeholderPillPlaceholder(kind);
      expect(placeholder.length).toBeGreaterThan(10);
      expect(placeholder.length).toBeLessThanOrEqual(80);
      expect(placeholder).not.toContain('\u2014');
      expect(pillBarPlaceholder('home', placeholder)).toBe(placeholder);
      expect(getStakeholderStarterPrompts(kind).length).toBeGreaterThanOrEqual(3);
      for (const starter of STAKEHOLDER_PHIL_COPY[kind].starterPrompts) {
        expect(starter.prompt).not.toContain('\u2014');
      }
    }
  });
});
