import { describe, expect, it } from 'vitest';
import {
  buildStakeholderRailSplit,
  formatStakeholderRoleTier,
  getStakeholderHatDescriptor,
  resolveStakeholderPillPlaceholder,
  resolveV8RailCatalog,
} from './v8StakeholderRailModel';

describe('v8StakeholderRailModel', () => {
  it('builds stakeholder rail splits, hat descriptors, and contextual Phil placeholders', () => {
    expect(formatStakeholderRoleTier('approver')).toBe('Approver');
    expect(formatStakeholderRoleTier(null)).toBe('Member');
    expect(getStakeholderHatDescriptor('corporate').badgeLabel).toBe('Corporate CSR');

    const split = buildStakeholderRailSplit('foundation');
    expect(split.primary.length).toBeGreaterThan(0);
    expect(split.all.length).toBe(split.primary.length + split.more.length);

    const resolved = resolveV8RailCatalog({
      isStakeholderPrincipal: true,
      principalKind: 'board',
      primaryIds: [],
      navPills: [],
    });
    expect(resolved.primary.length).toBeGreaterThan(0);

    expect(resolveStakeholderPillPlaceholder('board', 'fiduciary', null)).toContain('restricted');
    expect(resolveStakeholderPillPlaceholder('donor', 'home', 'Custom prompt')).toBe(
      'Custom prompt',
    );
  });
});
