import { describe, expect, it } from 'vitest';
import {
  ROLE_DOOR_DESCRIPTORS,
  buildPrincipalSlug,
  hashInviteTokenSha256,
  isRoleDoorKind,
  parseRoleDoorQuery,
  resolveRoleDoorBootstrap,
} from './roleDoorCatalog';

describe('roleDoorCatalog', () => {
  it('resolves all 6 doors cleanly without trapping non-nonprofits in EIN claim', async () => {
    expect(isRoleDoorKind('board')).toBe(true);
    expect(isRoleDoorKind('unknown')).toBe(false);
    expect(parseRoleDoorQuery('?type=nonprofit')).toBe('nonprofit');
    expect(parseRoleDoorQuery('?type=board')).toBe('board');
    expect(parseRoleDoorQuery('?type=foundation')).toBe('foundation');
    expect(parseRoleDoorQuery('?type=funder')).toBe('foundation');
    expect(parseRoleDoorQuery('?door=corporate')).toBe('corporate');
    expect(parseRoleDoorQuery(new URLSearchParams('role=donor'))).toBe('donor');
    expect(parseRoleDoorQuery('beneficiary')).toBe('beneficiary');
    expect(parseRoleDoorQuery('unknown-door')).toBe('nonprofit');
    expect((await hashInviteTokenSha256('token')).length).toBe(64);
    expect(buildPrincipalSlug('Acme Cloud!', 'user_123456789')).toBe('acme-cloud-user1234');

    const nonprofitBoot = resolveRoleDoorBootstrap({ typeParam: 'nonprofit' });
    expect(nonprofitBoot.bootstrapMode).toBe('ein_claim_onboarding');
    expect(nonprofitBoot.targetPath).toBe('/onboarding');
    expect(nonprofitBoot.requiresEinClaim).toBe(true);
    expect(nonprofitBoot.trapsInEinClaim).toBe(false);
    expect(ROLE_DOOR_DESCRIPTORS.nonprofit.landingPath).toBe('/onboarding');

    for (const door of ['board', 'foundation', 'corporate', 'donor', 'beneficiary'] as const) {
      const resolved = resolveRoleDoorBootstrap({ typeParam: door, inviteToken: ' tok_123 ' });
      expect(resolved.bootstrapMode).toBe('fast_principal_provision');
      expect(resolved.targetPath).toBe('/dashboard');
      expect(resolved.requiresEinClaim).toBe(false);
      expect(resolved.trapsInEinClaim).toBe(false);
      expect(resolved.seedsCsrPolicy).toBe(door === 'corporate');
      expect(resolved.acceptsInviteToken).toBe(true);
      expect(resolved.sanitizedInviteToken).toBe('tok_123');
    }
  });
});
