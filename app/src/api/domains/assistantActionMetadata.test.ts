import { describe, expect, it, vi, beforeEach } from 'vitest';

const clientMocks = vi.hoisted(() => ({
  rpc: vi.fn(async () => ({ data: null, error: null })),
  from: vi.fn(),
  getUser: vi.fn(async () => ({ data: { user: null }, error: null })),
}));

vi.mock('@api/client', () => ({
  default: {
    rpc: clientMocks.rpc,
    supabase: { from: clientMocks.from, auth: { getUser: clientMocks.getUser } },
  },
}));

import {
  WRITE_ACTIONS,
  ACTION_CAPABILITY_KEYS,
  checkActionCapability,
  isCapabilityGatedAction,
  resolveActionCapability,
} from './assistantActionMetadata';

describe('assistantActionMetadata: member-task-assign', () => {
  it('is registered as a governed write action (drafts a work item, not an inline write)', () => {
    expect(WRITE_ACTIONS.has('member-task-assign')).toBe(true);
  });

  it('routes through the operations.routing capability key', () => {
    expect(ACTION_CAPABILITY_KEYS['member-task-assign']).toBe('operations.routing');
  });
});

describe('assistantActionMetadata: capability requirements', () => {
  it('gates every write action and everything carrying a routing key', () => {
    for (const action of WRITE_ACTIONS) expect(isCapabilityGatedAction(action)).toBe(true);
    for (const action of Object.keys(ACTION_CAPABILITY_KEYS)) {
      expect(isCapabilityGatedAction(action)).toBe(true);
    }
  });

  it('resolves an access requirement for every gated action', () => {
    // The deny-by-default rule only helps if the map is complete today, so a
    // gap shows up here rather than as a runtime refusal for a real user.
    const gated = new Set([...WRITE_ACTIONS, ...Object.keys(ACTION_CAPABILITY_KEYS)]);
    for (const action of gated) {
      const requirement = resolveActionCapability(action);
      expect(requirement, `no access requirement mapped for "${action}"`).not.toBeNull();
      expect(requirement?.featureCapability).toMatch(/^feature:/);
      expect(requirement?.maxRoleTier).toBeGreaterThanOrEqual(0);
      // 5 is volunteer, 6 intern, 99 unknown. No gated write reaches them.
      expect(requirement?.maxRoleTier).toBeLessThanOrEqual(4);
    }
  });

  it('keeps financial and approval-shaped actions at or above the director tier', () => {
    for (const action of [
      'donor-add',
      'sid-expense-intake',
      'sid-vendor-add',
      'sid-overhead-setup',
      'program-artifact-approve',
      'program-artifact-publish',
    ]) {
      expect(resolveActionCapability(action)?.maxRoleTier).toBeLessThanOrEqual(2);
    }
  });
});

describe('checkActionCapability: deny by default', () => {
  beforeEach(() => vi.clearAllMocks());

  it('refuses a write action that has no mapped capability, without any lookup', async () => {
    // The failure mode this guards: a new action added to WRITE_ACTIONS but
    // never mapped must refuse rather than run unchecked.
    WRITE_ACTIONS.add('some-unmapped-write');
    try {
      const decision = await checkActionCapability('some-unmapped-write', 'np-1');
      expect(decision.allowed).toBe(false);
      expect(decision.reason).toBe('unmapped_action');
      expect(decision.message).toContain('not mapped to a permission');
      expect(clientMocks.rpc).not.toHaveBeenCalled();
    } finally {
      WRITE_ACTIONS.delete('some-unmapped-write');
    }
  });

  it('refuses a mapped action with no workspace', async () => {
    const decision = await checkActionCapability('donor-add', '');
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe('no_workspace');
    expect(clientMocks.rpc).not.toHaveBeenCalled();
  });

  it('lets ungated read actions through untouched', async () => {
    const decision = await checkActionCapability('event-list', 'np-1');
    expect(decision.allowed).toBe(true);
    expect(clientMocks.rpc).not.toHaveBeenCalled();
  });
});
