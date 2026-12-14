import { describe, expect, it } from 'vitest';

import {
  evaluateGovernance,
  type BoardMemberRow,
  type GovernanceInput,
  type PolicyAttestation,
} from './governance.ts';

const AS_OF = new Date('2026-09-07T00:00:00Z');

const member = (over: Partial<BoardMemberRow> & { name: string }): BoardMemberRow => ({
  id: over.name.toLowerCase(),
  role: 'Director',
  is_active: true,
  start_date: '2024-01-01',
  end_date: null,
  email: `${over.name.toLowerCase()}@example.org`,
  ...over,
});

const base: GovernanceInput = {
  board: [member({ name: 'Ana' }), member({ name: 'Ben' }), member({ name: 'Cyd' })],
  compensatedEmails: [],
  attestations: [],
  asOf: AS_OF,
};

const byId = (input: GovernanceInput, id: string) => {
  const found = evaluateGovernance(input).find((o) => o.id === id);
  if (!found) throw new Error(`no obligation ${id}`);
  return found;
};

describe('board size', () => {
  it('accepts three or more voting members', () => {
    expect(byId(base, 'governance.board-size').status).toBe('met');
  });

  /**
   * The IRS sets no minimum, so a two-person board is an exposure and not a
   * violation of anything citable. It reads at_risk, never unmet.
   */
  it('calls a board under three at risk rather than unmet', () => {
    const o = byId({ ...base, board: base.board!.slice(0, 2) }, 'governance.board-size');
    expect(o.status).toBe('at_risk');
    expect(o.severity).toBe('high');
    expect(o.finding).toContain('IRS sets no minimum');
  });

  it('does not count members marked inactive', () => {
    const board = [...base.board!, member({ name: 'Dee', is_active: false })];
    expect(byId({ ...base, board }, 'governance.board-size').evidence[0].value).toBe('3');
  });

  it('reads an absent board as unknown', () => {
    expect(byId({ ...base, board: null }, 'governance.board-size').status).toBe('unknown');
    expect(byId({ ...base, board: [] }, 'governance.board-size').status).toBe('unknown');
  });
});

describe('board independence', () => {
  it('reads a board with no compensated members as a majority independent', () => {
    const o = byId(base, 'governance.board-independence');
    expect(o.status).toBe('met');
    expect(o.finding).toContain('3 of 3');
  });

  it('flags a board without an independent majority', () => {
    const o = byId(
      { ...base, compensatedEmails: ['ana@example.org', 'ben@example.org'] },
      'governance.board-independence',
    );
    expect(o.status).toBe('at_risk');
    expect(o.finding).toContain('1 of 3');
  });

  /** Exactly half is not a majority. */
  it('treats a two-two split as short of a majority', () => {
    const board = [...base.board!, member({ name: 'Dee' })];
    const o = byId(
      { ...base, board, compensatedEmails: ['ana@example.org', 'ben@example.org'] },
      'governance.board-independence',
    );
    expect(o.status).toBe('at_risk');
  });

  it('matches payroll case-insensitively and ignores surrounding space', () => {
    const o = byId(
      { ...base, compensatedEmails: ['  ANA@Example.org '] },
      'governance.board-independence',
    );
    expect(o.finding).toContain('2 of 3');
  });

  it('cannot judge independence with no payroll to match against', () => {
    expect(byId({ ...base, compensatedEmails: null }, 'governance.board-independence').status).toBe(
      'unknown',
    );
  });
});

describe('board terms', () => {
  it('passes when every active member is inside their term', () => {
    expect(byId(base, 'governance.board-terms').status).toBe('met');
  });

  it('flags an active member whose term already ended', () => {
    const board = [...base.board!, member({ name: 'Dee', end_date: '2025-06-30' })];
    const o = byId({ ...base, board }, 'governance.board-terms');
    expect(o.status).toBe('unmet');
    expect(o.severity).toBe('low');
    expect(o.evidence.some((e) => e.value.includes('Dee'))).toBe(true);
  });

  it('does not flag a term that has not ended yet', () => {
    const board = [...base.board!, member({ name: 'Dee', end_date: '2027-06-30' })];
    expect(byId({ ...base, board }, 'governance.board-terms').status).toBe('met');
  });
});

describe('attested policies', () => {
  const attest = (over: Partial<PolicyAttestation> = {}): PolicyAttestation => ({
    policy: 'conflict-of-interest',
    attestedBy: 'Ana Reyes',
    attestedAt: '2026-02-11T00:00:00Z',
    documentUrl: null,
    ...over,
  });

  /**
   * No table knows whether a written policy exists, so absence is unknown and
   * never a failure. Rendering it as a failure would put a red mark on an
   * organization that has the policy and has simply not been asked.
   */
  it('reads an unanswered policy question as unknown', () => {
    const o = byId(base, 'governance.conflict-of-interest');
    expect(o.status).toBe('unknown');
    expect(o.severity).toBeNull();
    expect(o.remedy?.action).toBe('record-policy');
  });

  it('records who confirmed the policy and when', () => {
    const o = byId({ ...base, attestations: [attest()] }, 'governance.conflict-of-interest');
    expect(o.status).toBe('met');
    expect(o.finding).toContain('Ana Reyes');
    expect(o.finding).toContain('February 11, 2026');
  });

  it('still asks for the document when the attestation has none attached', () => {
    const o = byId({ ...base, attestations: [attest()] }, 'governance.conflict-of-interest');
    expect(o.remedy?.action).toBe('attach-evidence');
  });

  it('asks for nothing once the written policy is attached', () => {
    const o = byId(
      { ...base, attestations: [attest({ documentUrl: 'https://example.org/coi.pdf' })] },
      'governance.conflict-of-interest',
    );
    expect(o.remedy).toBeNull();
  });

  it('keeps each policy question independent', () => {
    const input = { ...base, attestations: [attest()] };
    expect(byId(input, 'governance.conflict-of-interest').status).toBe('met');
    expect(byId(input, 'governance.whistleblower').status).toBe('unknown');
    expect(byId(input, 'governance.document-retention').status).toBe('unknown');
    expect(byId(input, 'governance.return-review').status).toBe('unknown');
    expect(byId(input, 'governance.compensation-review').status).toBe('unknown');
  });
});

describe('evaluateGovernance', () => {
  it('returns every Part VI obligation with a unique id and a cited authority', () => {
    const all = evaluateGovernance(base);
    expect(all).toHaveLength(8);
    expect(new Set(all.map((o) => o.id)).size).toBe(8);
    for (const o of all) {
      expect(o.authority.citation.length).toBeGreaterThan(0);
      expect(o.domain).toBe('governance');
    }
  });
});
