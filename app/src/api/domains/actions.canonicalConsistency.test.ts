import { describe, expect, it } from 'vitest';
import { CanonicalActions } from './actions';
import { PHIL_SURFACE_WRITES } from '@features/phil';

/**
 * CanonicalActions vs the platform surface registry (Track A3).
 *
 * `src/api/domains/actions.ts` has always recorded an explicit AI judgement per
 * action (`ai.enabled`, `ai.requiresConfirmation`) with reasons written by
 * hand, for example `delete_transaction` being "Too destructive for AI to
 * initiate autonomously". Nothing in Phil ever read it, so the judgement sat in
 * the codebase describing an agent that could not see it, and nothing stopped
 * the surface registry from granting exactly what this file forbids.
 *
 * These tests are the seam. The safety direction is one-way and absolute: an
 * action the platform marks `ai.enabled: false` may never be writable by Phil.
 * The reverse is deliberately NOT asserted, because `ai.enabled: true` is a
 * permission the platform grants, while a registry level of 'none' is a
 * statement about what is wired today. Those two can honestly disagree.
 */

type CanonicalAction = {
  name: string;
  ai?: { enabled?: boolean; requiresConfirmation?: boolean };
};

const actions = Object.values(CanonicalActions) as unknown as CanonicalAction[];

describe('CanonicalActions and the platform surface registry agree', () => {
  it('has actions to check (guards against the registry being emptied)', () => {
    expect(actions.length).toBeGreaterThan(0);
    expect(actions.every((action) => typeof action.name === 'string')).toBe(true);
  });

  it('never grants Phil an action the platform marks ai.enabled false', () => {
    const forbidden = actions.filter((action) => action.ai?.enabled === false);
    // delete_transaction is the one today. If this list empties, the assertion
    // below stops testing anything, so pin that it is non-empty.
    expect(forbidden.length).toBeGreaterThan(0);

    for (const action of forbidden) {
      const write = PHIL_SURFACE_WRITES[action.name];
      if (!write) continue; // Absent is fine: the flat lookup fails closed to 'none'.
      expect(write.level, `${action.name} is ai.enabled:false but writable`).toBe('none');
    }
  });

  it('never auto-commits an action the platform says needs confirmation', () => {
    const needsConfirmation = actions.filter(
      (action) => action.ai?.enabled === true && action.ai?.requiresConfirmation === true,
    );
    expect(needsConfirmation.length).toBeGreaterThan(0);

    for (const action of needsConfirmation) {
      const write = PHIL_SURFACE_WRITES[action.name];
      if (!write) continue;
      expect(write.level, `${action.name} requires confirmation but is 'auto'`).not.toBe('auto');
    }
  });

  it('gives every refused canonical action an honest sentence to say', () => {
    for (const action of actions) {
      const write = PHIL_SURFACE_WRITES[action.name];
      if (!write || write.level !== 'none') continue;
      expect(write.reason, `${action.name} refuses without explaining`).toBeTruthy();
      expect((write.reason ?? '').length).toBeGreaterThan(20);
    }
  });

  it('files each folded canonical action on a real surface', () => {
    for (const action of actions) {
      const write = PHIL_SURFACE_WRITES[action.name];
      if (!write) continue;
      expect(write.surface, `${action.name} has no home surface`).toBeTruthy();
    }
  });
});
