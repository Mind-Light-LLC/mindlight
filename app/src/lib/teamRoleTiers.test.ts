/**
 * The team-invite gate. Every assertion here describes a privilege-escalation
 * path: a member inviting someone at or above their own level, an unknown role
 * being treated as leadership, or a missing capability being ignored.
 *
 * This module is a CLIENT MIRROR of `public.can_manage_nonprofit_team_role`
 * (migration 20260706081144_fix_team_invite_flow.sql). The database is the real
 * enforcement point via RLS; drift here means the UI offers an action the
 * server will reject, or hides one it would allow. When the SQL tiers change,
 * these tests are the checklist for updating the mirror.
 */
import { describe, expect, it } from 'vitest';
import {
  TEAM_INVITE_CAPABILITY,
  TEAM_ROLE_TIER,
  canInviteTeamRole,
  getTeamRoleTier,
} from './teamRoleTiers';

const LEADERSHIP = ['founder', 'owner', 'executive_director', 'board_chair'];
const TIER_ONE = ['admin', 'board_member'];
const MID = ['director', 'development_director', 'program_director', 'finance', 'operations'];
const LOW = ['manager', 'staff', 'member', 'volunteer', 'intern'];
const WITH_CAP = [TEAM_INVITE_CAPABILITY];

describe('getTeamRoleTier', () => {
  it('places leadership at tier 0 and admin/board at tier 1', () => {
    for (const role of LEADERSHIP) expect(getTeamRoleTier(role)).toBe(0);
    for (const role of TIER_ONE) expect(getTeamRoleTier(role)).toBe(1);
  });

  it('orders the ladder strictly downward: leadership < admin < director < manager < staff < volunteer < intern', () => {
    expect(getTeamRoleTier('founder')).toBeLessThan(getTeamRoleTier('admin'));
    expect(getTeamRoleTier('admin')).toBeLessThan(getTeamRoleTier('director'));
    expect(getTeamRoleTier('director')).toBeLessThan(getTeamRoleTier('manager'));
    expect(getTeamRoleTier('manager')).toBeLessThan(getTeamRoleTier('staff'));
    expect(getTeamRoleTier('staff')).toBeLessThan(getTeamRoleTier('volunteer'));
    expect(getTeamRoleTier('volunteer')).toBeLessThan(getTeamRoleTier('intern'));
  });

  it('FAILS CLOSED to tier 99 for null, undefined, empty and "none" — DB parity with the SQL ELSE arm', () => {
    for (const missing of [null, undefined, '', 'none']) {
      expect(getTeamRoleTier(missing)).toBe(99);
    }
  });

  it('fails closed for an unknown role rather than defaulting to leadership', () => {
    for (const unknown of ['superuser', 'root', 'ceo', 'god-mode', '0']) {
      expect(getTeamRoleTier(unknown), `${unknown} was not failed closed`).toBe(99);
    }
  });

  it('is case-insensitive, so a capitalized role keeps its real tier', () => {
    expect(getTeamRoleTier('FOUNDER')).toBe(0);
    expect(getTeamRoleTier('Admin')).toBe(1);
    expect(getTeamRoleTier('Intern')).toBe(6);
  });

  it('honours an explicit fallback but still fails closed by default', () => {
    expect(getTeamRoleTier('unknown', 5)).toBe(5);
    expect(getTeamRoleTier('unknown')).toBe(99);
  });

  it('has no role mapped above tier 6, so 99 stays an unambiguous "unknown" marker', () => {
    for (const tier of Object.values(TEAM_ROLE_TIER)) {
      expect(tier).toBeLessThanOrEqual(6);
    }
  });
});

describe('canInviteTeamRole — leadership (tier 0 and 1)', () => {
  it('lets leadership invite at their own tier and below', () => {
    for (const actor of LEADERSHIP) {
      for (const target of [...LEADERSHIP, ...TIER_ONE, ...MID, ...LOW]) {
        expect(canInviteTeamRole(actor, target), `${actor} could not invite ${target}`).toBe(true);
      }
    }
  });

  it('lets an admin invite peers and below, but NOT leadership above them', () => {
    for (const target of [...TIER_ONE, ...MID, ...LOW]) {
      expect(canInviteTeamRole('admin', target), `admin could not invite ${target}`).toBe(true);
    }
    for (const target of LEADERSHIP) {
      expect(canInviteTeamRole('admin', target), `admin escalated to ${target}`).toBe(false);
    }
  });

  it('does not need the capability flag — leadership rights are inherent', () => {
    expect(canInviteTeamRole('founder', 'staff', [])).toBe(true);
    expect(canInviteTeamRole('admin', 'staff', [])).toBe(true);
  });

  it('SHARP EDGE: leadership may "invite" an unknown target role — the mirror does not validate the vocabulary', () => {
    // Unknown targets land at tier 99, which is below leadership, so the tier
    // rule permits it. Pinned deliberately rather than asserted as safe: this
    // mirror decides RANK, not whether a role exists. The invite form and the
    // DB constrain the vocabulary, and they are what must reject a typo.
    expect(canInviteTeamRole('founder', 'not-a-real-role')).toBe(true);
  });
});

describe('canInviteTeamRole — below leadership, without the capability', () => {
  it('refuses every invite for mid and low tiers when the capability is absent', () => {
    for (const actor of [...MID, ...LOW]) {
      for (const target of [...LEADERSHIP, ...MID, ...LOW]) {
        expect(canInviteTeamRole(actor, target, []), `${actor} invited ${target} uncapped`).toBe(
          false,
        );
      }
    }
  });

  it('refuses when the capability list holds a different capability', () => {
    expect(canInviteTeamRole('manager', 'staff', ['feature:something_else'])).toBe(false);
  });

  it('defaults the capability list to empty, so omitting it never grants rights', () => {
    expect(canInviteTeamRole('manager', 'staff')).toBe(false);
  });
});

describe('canInviteTeamRole — below leadership, WITH the capability', () => {
  it('allows inviting STRICTLY below their own tier', () => {
    expect(canInviteTeamRole('director', 'manager', WITH_CAP)).toBe(true);
    expect(canInviteTeamRole('director', 'staff', WITH_CAP)).toBe(true);
    expect(canInviteTeamRole('manager', 'volunteer', WITH_CAP)).toBe(true);
    expect(canInviteTeamRole('staff', 'intern', WITH_CAP)).toBe(true);
  });

  it('REFUSES same-tier invites — the capability is not a peer-cloning right', () => {
    expect(canInviteTeamRole('director', 'director', WITH_CAP)).toBe(false);
    expect(canInviteTeamRole('director', 'finance', WITH_CAP)).toBe(false); // both tier 2
    expect(canInviteTeamRole('staff', 'member', WITH_CAP)).toBe(false); // both tier 4
  });

  it('REFUSES upward invites — the core escalation guard', () => {
    for (const target of [...LEADERSHIP, ...TIER_ONE]) {
      expect(
        canInviteTeamRole('director', target, WITH_CAP),
        `director escalated to ${target}`,
      ).toBe(false);
      expect(canInviteTeamRole('intern', target, WITH_CAP), `intern escalated to ${target}`).toBe(
        false,
      );
    }
    expect(canInviteTeamRole('manager', 'director', WITH_CAP)).toBe(false);
    expect(canInviteTeamRole('volunteer', 'staff', WITH_CAP)).toBe(false);
  });

  it('does not let an intern (the floor) invite anyone real', () => {
    for (const target of [...LEADERSHIP, ...TIER_ONE, ...MID, ...LOW]) {
      expect(canInviteTeamRole('intern', target, WITH_CAP), `intern invited ${target}`).toBe(false);
    }
  });
});

describe('canInviteTeamRole — unknown and missing actor roles', () => {
  it('gives an actor with no role no invite rights, capability or not', () => {
    for (const actor of [null, undefined, '', 'none']) {
      expect(canInviteTeamRole(actor, 'staff', WITH_CAP), `roleless actor invited staff`).toBe(
        false,
      );
      expect(canInviteTeamRole(actor, 'founder', WITH_CAP)).toBe(false);
    }
  });

  it('gives an actor with an UNRECOGNIZED role no invite rights — a made-up role is not a backdoor', () => {
    for (const actor of ['superuser', 'root', 'ceo']) {
      expect(canInviteTeamRole(actor, 'staff', WITH_CAP), `${actor} invited staff`).toBe(false);
      expect(canInviteTeamRole(actor, 'intern', WITH_CAP), `${actor} invited intern`).toBe(false);
    }
  });

  it('never lets an unknown actor reach leadership even with the capability', () => {
    expect(canInviteTeamRole('mystery', 'founder', WITH_CAP)).toBe(false);
  });
});

describe('canInviteTeamRole — invariants that must hold for every role pair', () => {
  const ALL = [...LEADERSHIP, ...TIER_ONE, ...MID, ...LOW];

  it('nobody below tier 1 can ever invite someone strictly above themselves', () => {
    for (const actor of ALL) {
      const actorTier = getTeamRoleTier(actor);
      if (actorTier <= 1) continue;
      for (const target of ALL) {
        if (getTeamRoleTier(target) >= actorTier) continue;
        expect(
          canInviteTeamRole(actor, target, WITH_CAP),
          `${actor}(t${actorTier}) escalated to ${target}(t${getTeamRoleTier(target)})`,
        ).toBe(false);
      }
    }
  });

  it('only leadership can invite leadership', () => {
    for (const actor of ALL) {
      for (const target of LEADERSHIP) {
        const expected = getTeamRoleTier(actor) === 0;
        expect(
          canInviteTeamRole(actor, target, WITH_CAP),
          `${actor} -> ${target} expected ${expected}`,
        ).toBe(expected);
      }
    }
  });

  it('is a pure decision — repeated calls agree and inputs are not mutated', () => {
    const caps = [...WITH_CAP];
    expect(canInviteTeamRole('director', 'staff', caps)).toBe(
      canInviteTeamRole('director', 'staff', caps),
    );
    expect(caps).toEqual(WITH_CAP);
  });
});
