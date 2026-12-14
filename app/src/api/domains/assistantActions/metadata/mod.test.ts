import { describe, expect, it } from 'vitest';
import {
  CLIENT_TOOL_META,
  declaredAccessRequirements,
  declaredCapabilityKeys,
  declaredClientToolNames,
  declaredClientWrites,
  declaredEdgeWrites,
} from './mod';
import { ACTION_CAPABILITY_KEYS, WRITE_ACTIONS } from '../../assistantActionMetadata';

/**
 * Cell F3: the lists derived from the per-area client metadata, and that the
 * shared maps really spread them.
 */
describe('client tool metadata derivations', () => {
  const entries = Object.entries(CLIENT_TOOL_META);
  const commits = (risk: string | undefined) =>
    (risk ?? 'commits_on_approve') === 'commits_on_approve';

  it('lists every declared name exactly once', () => {
    expect(declaredClientToolNames().sort()).toEqual(Object.keys(CLIENT_TOOL_META).sort());
  });

  it('splits commits by where they run, and leaves drafts out', () => {
    expect(declaredClientWrites().sort()).toEqual(
      entries
        .filter(([, m]) => m.runs === 'client' && commits(m.risk))
        .map(([n]) => n)
        .sort(),
    );
    expect(declaredEdgeWrites().sort()).toEqual(
      entries
        .filter(([, m]) => m.runs === 'edge' && commits(m.risk))
        .map(([n]) => n)
        .sort(),
    );
  });

  it('takes routing keys and access only from client tools', () => {
    for (const name of Object.keys(declaredCapabilityKeys())) {
      expect(CLIENT_TOOL_META[name]?.runs).toBe('client');
    }
    for (const name of Object.keys(declaredAccessRequirements())) {
      expect(CLIENT_TOOL_META[name]?.runs).toBe('client');
    }
  });

  // The client LAM allowlist side is checked by the Edge tool-list parity test.
  it('the shared maps spread every derived entry', () => {
    for (const name of declaredClientWrites()) expect(WRITE_ACTIONS.has(name)).toBe(true);
    for (const [name, key] of Object.entries(declaredCapabilityKeys())) {
      expect(ACTION_CAPABILITY_KEYS[name]).toBe(key);
    }
  });
});
