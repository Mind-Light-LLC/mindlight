import { describe, expect, it } from 'vitest';
import { ACTION_HANDLERS } from './actionHandlersRegistry';
import { WRITE_ACTIONS } from '../assistantActionMetadata';
import { PHIL_SURFACE_WRITES } from '@features/phil';

/**
 * The cross-namespace guard (Track C1 of the Planning Agent program).
 *
 * The approval path has two halves that speak different languages, and for a
 * long time nobody noticed they had stopped agreeing:
 *
 *   - `resolveWorkItemDraftExecution` resolves an `assistantActions` HANDLER
 *     name out of `phil_work_items.draft_action`.
 *   - A Phil-staged action's `target` is whatever names the capability, which
 *     for the Discovery Map toggles is a world-model capability name.
 *
 * The consequence was concrete: every bridged work item was written
 * `executable: false`, and "Approve and Run" answered "this draft action no
 * longer has an execution handler". Approval could not execute.
 *
 * The surface registry now DECLARES an executor per governed action, and the
 * bridge emits the canonical executable shape only when that executor says the
 * action id really is a handler name. These tests are what stop that claim from
 * ever being wrong: if someone marks an action `assistant_action` without a
 * handler behind it, CI fails here rather than a user's approval click failing
 * in production.
 */

const assistantActionWrites = Object.entries(PHIL_SURFACE_WRITES).filter(
  ([, write]) => write.executor === 'assistant_action',
);

describe('registry executors agree with the assistantActions namespace', () => {
  it('has assistant_action writes to check', () => {
    // If this ever hits zero the assertions below stop testing anything.
    expect(assistantActionWrites.length).toBeGreaterThan(0);
  });

  it('every assistant_action write names a real WRITE_ACTIONS id', () => {
    for (const [action] of assistantActionWrites) {
      expect(WRITE_ACTIONS.has(action), `${action} is not in WRITE_ACTIONS`).toBe(true);
    }
  });

  it('every assistant_action write has a handler that can actually run it', () => {
    for (const [action] of assistantActionWrites) {
      expect(typeof ACTION_HANDLERS[action], `${action} has no handler in ACTION_HANDLERS`).toBe(
        'function',
      );
    }
  });

  it('no world_model or edge_action write pretends to be a client handler', () => {
    // These execute server-side. Claiming a client handler would recreate the
    // exact dead-button defect: a row marked executable with nothing to run it.
    for (const [action, write] of Object.entries(PHIL_SURFACE_WRITES)) {
      if (write.executor !== 'world_model' && write.executor !== 'edge_action') continue;
      expect(
        ACTION_HANDLERS[action],
        `${action} is ${write.executor} but also has a client handler`,
      ).toBeUndefined();
    }
  });

  it('a forbidden action never declares an executor', () => {
    for (const [action, write] of Object.entries(PHIL_SURFACE_WRITES)) {
      if (write.level !== 'none') continue;
      expect(write.executor, `${action} is level none but declares an executor`).toBeNull();
    }
  });

  it('the Discovery Map toggles stay world_model until a real endpoint exists', () => {
    // Their handlers live edge-side behind a CapabilityContext, so there is no
    // client execute path yet. This is the one place approval still cannot run,
    // and it is deliberate rather than forgotten.
    for (const action of [
      'set_public_context_enabled',
      'set_program_public_visibility',
      'set_campaign_map_visibility',
    ]) {
      expect(PHIL_SURFACE_WRITES[action]?.executor).toBe('world_model');
    }
  });
});
