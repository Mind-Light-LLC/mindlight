import { describe, expect, it } from 'vitest';
import { ACTION_HANDLERS } from './actionHandlersRegistry';
import { CLIENT_TOOL_META } from './metadata/mod';
import {
  checkActionCapability,
  isCapabilityGatedAction,
  PRE_F3_UNGATED_ACTIONS,
  resolveActionCapability,
  WRITE_ACTIONS,
} from '../assistantActionMetadata';

/**
 * Cell F3: the client half of every Phil tool declared after F3 lives in
 * `metadata/<area>.ts`. The Edge Deno tool-list parity test matches those
 * entries to the Edge declarations; this one matches them to real handlers and
 * proves the capability gate fails closed for a handler nobody mapped.
 */
describe('client tool metadata contract', () => {
  it('every client-run declared tool has a handler', () => {
    for (const [name, meta] of Object.entries(CLIENT_TOOL_META)) {
      if (meta.runs !== 'client') continue;
      expect(typeof ACTION_HANDLERS[name], `${name} has no handler in ACTION_HANDLERS`).toBe(
        'function',
      );
    }
  });

  it('every edge-run declared tool has no client handler', () => {
    for (const [name, meta] of Object.entries(CLIENT_TOOL_META)) {
      if (meta.runs !== 'edge') continue;
      expect(ACTION_HANDLERS[name], `${name} runs on the Edge but has a client handler`).toBe(
        undefined,
      );
    }
  });

  it('every handler is either a pre-F3 read or mapped to a permission', () => {
    for (const name of Object.keys(ACTION_HANDLERS)) {
      if (PRE_F3_UNGATED_ACTIONS.has(name)) continue;
      expect(resolveActionCapability(name), `${name} has no access mapping`).not.toBeNull();
    }
  });

  it('refuses a registered handler that has no metadata, before any lookup', async () => {
    ACTION_HANDLERS['some-unregistered-write'] = () =>
      Promise.resolve({ success: true, data: null, message: 'ran' });
    try {
      const decision = await checkActionCapability('some-unregistered-write', 'np-1');
      expect(decision.allowed).toBe(false);
      expect(decision.reason).toBe('unmapped_action');
    } finally {
      delete ACTION_HANDLERS['some-unregistered-write'];
    }
  });

  it('the gate fails closed for a name nobody mapped', () => {
    expect(isCapabilityGatedAction('some-new-handler')).toBe(true);
    expect(resolveActionCapability('some-new-handler')).toBeNull();
    for (const name of PRE_F3_UNGATED_ACTIONS) {
      expect(isCapabilityGatedAction(name), name).toBe(false);
      expect(WRITE_ACTIONS.has(name), name).toBe(false);
    }
  });
});
