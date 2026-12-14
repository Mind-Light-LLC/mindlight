import { describe, expect, it } from 'vitest';
import { parseTaskProposer, proposerMarkLabel } from './taskProposer';

const KEY_ID = '7c1f0e9a-2b3d-4c5e-8f90-1a2b3c4d5e6f';

const stamped = (over: Record<string, unknown> = {}) => ({
  origin: `mcp.key.${KEY_ID}`,
  mode: 'human_approval_required',
  proposer: {
    kind: 'mcp_key',
    keyId: KEY_ID,
    keyName: 'Grant scout',
    actsForUserId: 'user-1',
    clientLabel: 'Claude Desktop',
    ...over,
  },
});

describe('parseTaskProposer', () => {
  it('reads the stamped proposer, keeping the key name apart from the client label', () => {
    expect(parseTaskProposer(stamped())).toEqual({
      kind: 'mcp_key',
      keyId: KEY_ID,
      keyName: 'Grant scout',
      actsForUserId: 'user-1',
      clientLabel: 'Claude Desktop',
    });
  });

  it("maps Phil's own rows, and anything unknown, to no proposer", () => {
    expect(parseTaskProposer({ origin: 'phil_chat', mode: 'human_approval_required' })).toBe(null);
    expect(parseTaskProposer({})).toBeNull();
    expect(parseTaskProposer(null)).toBeNull();
    expect(parseTaskProposer('mcp.key.abc')).toBeNull();
    expect(parseTaskProposer([stamped()])).toBeNull();
  });

  it('says an outside agent proposed a row staged before the stamp, without inventing a name', () => {
    const legacy = parseTaskProposer({ origin: `mcp.key.${KEY_ID}` }, 'user-2');
    expect(legacy).toEqual({
      kind: 'mcp_key',
      keyId: KEY_ID,
      keyName: null,
      actsForUserId: 'user-2',
      clientLabel: null,
    });
    expect(parseTaskProposer({ origin: 'mcp.key.' })).toBeNull();
    expect(parseTaskProposer({ origin: 'mcp.key.<script>' })).toBeNull();
  });

  it('never reads a malformed name as a name', () => {
    const odd = parseTaskProposer(stamped({ keyName: 42, clientLabel: '   ' }));
    expect(odd?.keyName).toBeNull();
    expect(odd?.clientLabel).toBeNull();
    const noKey = parseTaskProposer({ proposer: { kind: 'mcp_key', keyName: 'Grant scout' } });
    expect(noKey).toBeNull();
    const otherKind = parseTaskProposer({ proposer: { kind: 'oauth', keyId: KEY_ID } });
    expect(otherKind).toBeNull();
  });

  it('bounds a long key name so the timestamp beside it stays readable', () => {
    const long = parseTaskProposer(stamped({ keyName: `  ${'Grant scout '.repeat(10)}  ` }));
    expect(long?.keyName?.length).toBeLessThanOrEqual(48);
    expect(long?.keyName?.endsWith('…')).toBe(true);
  });

  it('falls back to requested_by when the stamp names no person', () => {
    expect(parseTaskProposer(stamped({ actsForUserId: null }), 'user-3')?.actsForUserId).toBe(
      'user-3',
    );
  });
});

describe('proposerMarkLabel', () => {
  const proposer = parseTaskProposer(stamped())!;

  it("names the key, never the agent's self-reported client", () => {
    expect(proposerMarkLabel(proposer, null)).toBe('Proposed by Grant scout');
    expect(proposerMarkLabel(proposer, null)).not.toContain('Claude Desktop');
  });

  it('adds "for you" only when the key acts for the person looking', () => {
    expect(proposerMarkLabel(proposer, 'user-1')).toBe('Proposed by Grant scout for you');
    expect(proposerMarkLabel(proposer, 'user-9')).toBe('Proposed by Grant scout');
  });

  it('says "an outside agent" when the key has no stamped name', () => {
    const legacy = parseTaskProposer({ origin: `mcp.key.${KEY_ID}` })!;
    expect(proposerMarkLabel(legacy, 'user-1')).toBe('Proposed by an outside agent');
  });
});
