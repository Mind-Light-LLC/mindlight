import { describe, expect, it } from 'vitest';
import {
  canInviteRelationshipRole,
  getRelationshipAccessPreset,
  getRelationshipRoleTier,
  normalizeDbTeamRole,
  RELATIONSHIP_ACCESS_PRESETS,
  resolveEffectiveTeamCapabilities,
  resolveRoleDashboardAllowlist,
} from './relationshipAccessPresets';

describe('relationshipAccessPresets — 9-persona matrix', () => {
  it('defines all 9 core relationships across workspace, donor_portal, and public doors', () => {
    const corePersonas = [
      'field_worker',
      'volunteer',
      'staff',
      'admin',
      'executive_director',
      'board_member',
      'foundation_representative',
      'donor',
      'govt_official',
    ] as const;

    for (const persona of corePersonas) {
      const preset = getRelationshipAccessPreset(persona);
      expect(preset, `missing preset for ${persona}`).not.toBeNull();
      expect(preset?.persona).toBe(persona);
    }

    expect(RELATIONSHIP_ACCESS_PRESETS.executive_director.door).toBe('workspace');
    expect(RELATIONSHIP_ACCESS_PRESETS.admin.door).toBe('workspace');
    expect(RELATIONSHIP_ACCESS_PRESETS.board_member.door).toBe('workspace');
    expect(RELATIONSHIP_ACCESS_PRESETS.staff.door).toBe('workspace');
    expect(RELATIONSHIP_ACCESS_PRESETS.field_worker.door).toBe('workspace');
    expect(RELATIONSHIP_ACCESS_PRESETS.volunteer.door).toBe('workspace');
    expect(RELATIONSHIP_ACCESS_PRESETS.donor.door).toBe('donor_portal');
    expect(RELATIONSHIP_ACCESS_PRESETS.foundation_representative.door).toBe('public');
    expect(RELATIONSHIP_ACCESS_PRESETS.govt_official.door).toBe('public');
  });

  it('places field_worker at tier 4 (peer of staff) and normalizes DB persistence to staff', () => {
    expect(getRelationshipRoleTier('field_worker')).toBe(4);
    expect(normalizeDbTeamRole('field_worker')).toBe('staff');
    expect(normalizeDbTeamRole('board_member')).toBe('board_member');
    expect(canInviteRelationshipRole('admin', 'field_worker')).toBe(true);
    expect(canInviteRelationshipRole('field_worker', 'admin')).toBe(false);
  });

  it('grants board_member fiduciary oversight capabilities and scoped governance tabs by default', () => {
    const board = getRelationshipAccessPreset('board_member')!;
    expect(board.roleTier).toBe(1);
    expect(board.defaultCapabilities).toContain('feature:financial_command_center');
    expect(board.defaultCapabilities).toContain('feature:grant_orchestrator');
    expect(board.defaultCapabilities).not.toContain('feature:settings_admin');
    expect(board.visibleDataScopes).toContain('board_money_pack');
    expect(board.visibleDataScopes).toContain('restricted_funds');
    expect(board.visibleDataScopes).toContain('compensated_director_compliance');

    const tabs = resolveRoleDashboardAllowlist({ role: 'board_member', explicitAllowedTabs: null });
    expect(tabs).toEqual(
      expect.arrayContaining(['home', 'phil', 'financials', 'grants', 'programs', 'settings']),
    );
  });

  it('scopes field_worker to field delivery tabs (programs, events) and blocks finance/donors by default', () => {
    const fw = getRelationshipAccessPreset('field_worker')!;
    expect(fw.defaultCapabilities).toContain('feature:impact_crm');
    expect(fw.defaultCapabilities).not.toContain('feature:financial_command_center');
    expect(fw.defaultCapabilities).not.toContain('feature:grant_orchestrator');
    expect(fw.approverRole).toBe('program_director');

    const tabs = resolveRoleDashboardAllowlist({ role: 'field_worker', explicitAllowedTabs: null });
    expect(tabs).toEqual(
      expect.arrayContaining(['home', 'phil', 'programs', 'events', 'settings']),
    );
    expect(tabs).not.toContain('financials');
    expect(tabs).not.toContain('donors');
    expect(tabs).not.toContain('grants');
  });

  it('scopes volunteer to volunteerConfig.allowed_tabs or default volunteer tabs with no stageable mutations', () => {
    const vol = getRelationshipAccessPreset('volunteer')!;
    expect(vol.roleTier).toBe(5);
    expect(vol.maxStageableRoleTier).toBeNull();
    expect(vol.defaultCapabilities).not.toContain('feature:financial_command_center');

    const customVolunteerTabs = resolveRoleDashboardAllowlist({
      role: 'volunteer',
      explicitAllowedTabs: null,
      volunteerAllowedTabs: ['events'],
    });
    expect(customVolunteerTabs).toEqual(expect.arrayContaining(['events', 'home', 'settings']));
    expect(customVolunteerTabs).not.toContain('financials');
  });

  it('respects explicit empty capabilities [] for Tier-0 unverified seats while falling back to preset defaults on null', () => {
    // Tier-0 unverified onboarding inserts `capabilities: []` intentionally
    expect(resolveEffectiveTeamCapabilities('staff', [])).toEqual([]);
    // Null capabilities on a role seat use the relationship preset's defaults
    expect(resolveEffectiveTeamCapabilities('board_member', null)).toContain(
      'feature:financial_command_center',
    );
    expect(resolveEffectiveTeamCapabilities('field_worker', undefined)).toContain(
      'feature:impact_crm',
    );
  });

  it('isolates external personas (foundation_representative, donor, govt_official) from internal workspace capabilities', () => {
    for (const ext of ['foundation_representative', 'donor', 'govt_official'] as const) {
      const preset = getRelationshipAccessPreset(ext)!;
      expect(preset.roleTier).toBe(99);
      expect(preset.canonicalDbRole).toBeNull();
      expect(preset.defaultCapabilities).toEqual([]);
      expect(preset.maxStageableRoleTier).toBeNull();
    }
    expect(RELATIONSHIP_ACCESS_PRESETS.foundation_representative.visibleDataScopes).toContain(
      'approved_grant_packets',
    );
    expect(RELATIONSHIP_ACCESS_PRESETS.donor.visibleDataScopes).toContain('own_gifts');
    expect(RELATIONSHIP_ACCESS_PRESETS.govt_official.visibleDataScopes).toContain('irs_bmf_990');
  });
});
