import { describe, expect, it } from 'vitest';
import { ACTION_HANDLERS } from './actionHandlersRegistry';
import {
  ACTION_CAPABILITY_KEYS,
  WRITE_ACTIONS,
  isCapabilityGatedAction,
  resolveActionCapability,
} from '../assistantActionMetadata';
import { PHIL_SURFACE_WRITES } from '@features/phil';

/**
 * LOI vertical: the DEFERRAL guard, client half (launch task T018).
 *
 * `create-application-folder` and `generate-loi-docx` sit in `WRITE_ACTIONS` and in the
 * capability maps, but there is no handler behind either one and no path that stages
 * them. That is a deliberate deferral past launch, not an oversight, and the Edge half
 * of the same claim lives in
 * `supabase/functions/tests/phil-loi-vertical-deferred.test.ts`.
 *
 * What these tests protect is the SHAPE of the half-state, in both directions:
 *
 *   - Down: no handler, no executor claim. A user who somehow names one of these gets
 *     an honest refusal rather than a silent no-op, because `assistantActions.execute`
 *     looks the handler up before it does anything else.
 *   - Up: the capability gate still maps them. If a later slice does mount the vertical,
 *     it cannot land ungated by accident; the access requirement is already there and a
 *     regression in it fails here.
 *
 * The failure this prevents is the one the executor-namespace guard next door was
 * written for: an action declared executable with nothing behind it, so approval clicks
 * do nothing and the product looks finished when it is not.
 */

const LOI_ACTIONS = ['create-application-folder', 'generate-loi-docx'] as const;

describe('the LOI vertical stays deferred on the client half', () => {
  it('both actions are still classified as governed writes', () => {
    // This is what makes the LAM risk policy resolve them `commits_on_approve` rather
    // than `draft` the moment anything does stage one. Dropping them from WRITE_ACTIONS
    // to tidy up would downgrade the risk class, which is the wrong direction.
    for (const action of LOI_ACTIONS) {
      expect(WRITE_ACTIONS.has(action), `${action} left WRITE_ACTIONS`).toBe(true);
      expect(isCapabilityGatedAction(action), `${action} is no longer capability-gated`).toBe(true);
    }
  });

  it('neither action has an execution handler', () => {
    for (const action of LOI_ACTIONS) {
      expect(
        ACTION_HANDLERS[action],
        `${action} gained a handler; the T018 deferral is stale and the checklist entry ` +
          `plus the Edge guard both need updating in the same change`,
      ).toBeUndefined();
    }
  });

  it('neither action claims an executor in the Phil surface registry', () => {
    // A `assistant_action` executor here would assert a client handler exists, which is
    // exactly the dead-button defect `executorNamespace.test.ts` documents.
    for (const action of LOI_ACTIONS) {
      expect(PHIL_SURFACE_WRITES[action], `${action} declared a write surface`).toBeUndefined();
    }
  });

  it('the capability gate is already mapped, so a later mount cannot land ungated', () => {
    for (const action of LOI_ACTIONS) {
      expect(ACTION_CAPABILITY_KEYS[action]).toMatch(/^grants\./);
      const requirement = resolveActionCapability(action);
      expect(requirement, `${action} lost its access requirement`).not.toBeNull();
      expect(requirement?.featureCapability).toBe('feature:grant_orchestrator');
    }
  });
});
