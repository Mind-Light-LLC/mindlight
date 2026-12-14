import {
  canAccessGovernedDomain,
  canSeeKind,
  decideGovernedDomainAccess,
  decideRecordAccess,
  GOVERNED_DOMAINS,
  isRecognizedWorkspaceRole,
  type MembershipFacts,
} from './recordAccess.ts';
import { describe, expect, it } from './testCompat.ts';

const seat = (
  role: string | null,
  capabilities: string[] = [],
  allowedTabs: string[] | null = null,
): MembershipFacts => ({
  resolved: true,
  isPlatformAdmin: false,
  isOwner: false,
  isOrgAdmin: false,
  team: { role, capabilities, allowedTabs },
});

describe('decideRecordAccess: refusals first', () => {
  it('a staff seat with no capabilities sees none of the gated kinds', () => {
    const a = decideRecordAccess(seat('staff'));
    expect(a.allowed).toEqual([]);
    expect(a.denied).toEqual(['finance', 'donors', 'volunteers']);
    expect(a.role).toBe('staff');
  });

  it('a viewer, unknown, or volunteer role sees none even if capabilities are passed', () => {
    expect(
      decideRecordAccess(seat('viewer', ['feature:financial_command_center'])).allowed,
    ).toEqual([]);
    expect(
      decideRecordAccess(seat('unknown_role', ['feature:financial_command_center'])).allowed,
    ).toEqual([]);
    expect(
      decideRecordAccess(seat('volunteer', ['feature:financial_command_center'])).allowed,
    ).toEqual([]);
    expect(decideRecordAccess(seat('   ', ['feature:financial_command_center'])).allowed).toEqual(
      [],
    );
    expect(decideRecordAccess(seat(null, ['feature:financial_command_center'])).allowed).toEqual(
      [],
    );
  });

  it('facts that could not be read deny everything', () => {
    const a = decideRecordAccess({ ...seat('admin'), resolved: false });
    expect(a.allowed).toEqual([]);
    expect(a.basis).toBe('unresolved');
  });

  it('no active seat denies everything', () => {
    expect(decideRecordAccess({ ...seat(null), team: null }).basis).toBe('no_seat');
  });

  it('a tab allowlist without the finance tab denies finance even with the capability', () => {
    const a = decideRecordAccess(seat('staff', ['feature:financial_command_center'], ['phil']));
    expect(canSeeKind(a, 'finance')).toBe(false);
    expect(canSeeKind(a, 'donors')).toBe(false);
  });

  it('an EMPTY allowlist still restricts, as the app reads it', () => {
    const a = decideRecordAccess(seat('staff', ['feature:financial_command_center'], []));
    expect(a.allowed).toEqual([]);
  });
});

describe('decideRecordAccess: who still sees everything', () => {
  it.each(['founder', 'executive_director', 'owner', 'admin'])('team role %s', (role) => {
    expect(decideRecordAccess(seat(role)).allowed).toEqual(['finance', 'donors', 'volunteers']);
  });

  it('leadership ignores a tab allowlist, as the app does', () => {
    expect(decideRecordAccess(seat('admin', [], ['phil'])).allowed).toHaveLength(3);
  });

  it('an org admin, the owner or a platform admin with no team row gets leadership role', () => {
    for (const k of ['isOrgAdmin', 'isOwner', 'isPlatformAdmin'] as const) {
      const a = decideRecordAccess({ ...seat(null), team: null, [k]: true });
      expect(a.basis).toBe('leadership');
      expect(isRecognizedWorkspaceRole(a.role)).toBe(true);
    }
  });

  it('staff holding the finance capability see finance and donors, not volunteers', () => {
    const a = decideRecordAccess(seat('staff', ['feature:financial_command_center']));
    expect(a.allowed).toEqual(['finance', 'donors']);
  });

  it('a legacy volunteers tab grant still admits volunteers', () => {
    const a = decideRecordAccess(seat('staff', ['feature:volunteer_management'], ['volunteers']));
    expect(a.allowed).toEqual(['volunteers']);
  });
});

describe('decideGovernedDomainAccess: grants, programs, and cases alongside finance, donors, volunteers', () => {
  it('leadership reads and writes all six governed domains', () => {
    const a = decideGovernedDomainAccess(seat('executive_director'));
    expect(a.allowedReads).toEqual(GOVERNED_DOMAINS);
    expect(a.allowedWrites).toEqual(GOVERNED_DOMAINS);
  });

  it('volunteers and interns read active programs only and are denied cases, grants, finance, and writes', () => {
    for (const role of ['volunteer', 'intern']) {
      const a = decideGovernedDomainAccess(seat(role, ['feature:grant_orchestrator']));
      expect(a.allowedReads).toEqual(['programs']);
      expect(a.allowedWrites).toEqual([]);
      expect(canAccessGovernedDomain(a, 'cases', 'read')).toBe(false);
      expect(canAccessGovernedDomain(a, 'grants', 'read')).toBe(false);
      expect(canAccessGovernedDomain(a, 'grants', 'write')).toBe(false);
      expect(canAccessGovernedDomain(a, 'finance', 'read')).toBe(false);
      expect(canAccessGovernedDomain(a, 'donors', 'read')).toBe(false);
    }
  });

  it('board members and board chairs are denied raw case records while keeping fiduciary grant and finance oversight', () => {
    const bm = decideGovernedDomainAccess(
      seat('board_member', ['feature:financial_command_center', 'feature:grant_orchestrator']),
    );
    expect(canAccessGovernedDomain(bm, 'cases', 'read')).toBe(false);
    expect(canAccessGovernedDomain(bm, 'cases', 'write')).toBe(false);
    expect(canAccessGovernedDomain(bm, 'grants', 'read')).toBe(true);
    expect(canAccessGovernedDomain(bm, 'grants', 'write')).toBe(false);
    expect(canAccessGovernedDomain(bm, 'finance', 'read')).toBe(true);
    expect(canAccessGovernedDomain(bm, 'finance', 'write')).toBe(false);

    const chair = decideGovernedDomainAccess(
      seat('board_chair', ['feature:financial_command_center', 'feature:grant_orchestrator']),
    );
    expect(canAccessGovernedDomain(chair, 'cases', 'read')).toBe(false);
    expect(canAccessGovernedDomain(chair, 'cases', 'write')).toBe(false);
    expect(canAccessGovernedDomain(chair, 'grants', 'write')).toBe(true);
  });

  it('caseworkers and staff read and write cases and programs, read grants, and cannot write grant awards', () => {
    const cw = decideGovernedDomainAccess(
      seat('caseworker', ['feature:grant_orchestrator', 'feature:impact_crm']),
    );
    expect(canAccessGovernedDomain(cw, 'cases', 'read')).toBe(true);
    expect(canAccessGovernedDomain(cw, 'cases', 'write')).toBe(true);
    expect(canAccessGovernedDomain(cw, 'programs', 'write')).toBe(true);
    expect(canAccessGovernedDomain(cw, 'grants', 'read')).toBe(true);
    expect(canAccessGovernedDomain(cw, 'grants', 'write')).toBe(false);
  });

  it('field workers are denied grants without the grant capability and admitted when granted', () => {
    const withoutGrants = decideGovernedDomainAccess(seat('field_worker', ['feature:impact_crm']));
    expect(canAccessGovernedDomain(withoutGrants, 'grants', 'read')).toBe(false);
    expect(canAccessGovernedDomain(withoutGrants, 'cases', 'read')).toBe(true);

    const withGrants = decideGovernedDomainAccess(
      seat('field_worker', ['feature:impact_crm', 'feature:grant_orchestrator']),
    );
    expect(canAccessGovernedDomain(withGrants, 'grants', 'read')).toBe(true);
    expect(canAccessGovernedDomain(withGrants, 'grants', 'write')).toBe(false);
  });

  it('grants managers can read and write grants while donors, missing, and unknown roles fail closed', () => {
    const gm = decideGovernedDomainAccess(seat('grants_manager', ['feature:grant_orchestrator']));
    expect(canAccessGovernedDomain(gm, 'grants', 'read')).toBe(true);
    expect(canAccessGovernedDomain(gm, 'grants', 'write')).toBe(true);

    for (const invalid of ['donor', 'foundation_representative', 'viewer', 'mystery', '', null]) {
      const denied = decideGovernedDomainAccess(
        seat(invalid, ['feature:grant_orchestrator', 'feature:financial_command_center']),
      );
      expect(denied.allowedReads).toEqual([]);
      expect(denied.allowedWrites).toEqual([]);
    }
  });
});
