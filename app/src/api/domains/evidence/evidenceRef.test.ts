import { describe, expect, it } from 'vitest';
import {
  descriptorColumns,
  EVIDENCE_DESCRIPTORS,
  EVIDENCE_KINDS,
  formatEvidenceRef,
  groupRefsByKind,
  isEvidenceKind,
  parseEvidenceRef,
} from './evidenceRef';
import { toEvidenceRecord, unresolvedRecord } from './evidenceRecord';

const UUID_A = '9f2a1c44-0d2b-4f8e-9a11-2b3c4d5e6f70';
const UUID_B = '11111111-2222-3333-4444-555555555555';

describe('parseEvidenceRef', () => {
  it('parses a well-formed ref', () => {
    expect(parseEvidenceRef(`outcome:${UUID_A}`)).toEqual({ kind: 'outcome', id: UUID_A });
  });

  it('rejects an unknown kind', () => {
    // Fails closed: an unknown kind would otherwise become a query against a
    // table nobody declared.
    expect(parseEvidenceRef(`vendor:${UUID_A}`)).toBeNull();
  });

  it('rejects a malformed id rather than querying with junk', () => {
    expect(parseEvidenceRef('outcome:not-a-uuid')).toBeNull();
    expect(parseEvidenceRef('outcome:')).toBeNull();
  });

  it('rejects refs with no separator, and non-strings', () => {
    expect(parseEvidenceRef('outcome')).toBeNull();
    expect(parseEvidenceRef(`:${UUID_A}`)).toBeNull();
    expect(parseEvidenceRef(null)).toBeNull();
    expect(parseEvidenceRef(42)).toBeNull();
  });

  it('round-trips through formatEvidenceRef', () => {
    expect(parseEvidenceRef(formatEvidenceRef('donation', UUID_B))).toEqual({
      kind: 'donation',
      id: UUID_B,
    });
  });
});

describe('the descriptor table', () => {
  it('covers every declared kind', () => {
    for (const kind of EVIDENCE_KINDS) {
      expect(EVIDENCE_DESCRIPTORS[kind]?.kind).toBe(kind);
    }
    expect(Object.keys(EVIDENCE_DESCRIPTORS).sort()).toEqual([...EVIDENCE_KINDS].sort());
  });

  it('selects id first and never selects a column twice', () => {
    for (const kind of EVIDENCE_KINDS) {
      const columns = descriptorColumns(EVIDENCE_DESCRIPTORS[kind]);
      expect(columns[0]).toBe('id');
      expect(new Set(columns).size).toBe(columns.length);
    }
  });

  it('gives every kind a value and a label column', () => {
    for (const kind of EVIDENCE_KINDS) {
      const d = EVIDENCE_DESCRIPTORS[kind];
      expect(d.valueColumn.length).toBeGreaterThan(0);
      expect(d.labelColumn.length).toBeGreaterThan(0);
      expect(d.labelFallback.length).toBeGreaterThan(0);
    }
  });

  it('isEvidenceKind narrows correctly', () => {
    expect(isEvidenceKind('outcome')).toBe(true);
    expect(isEvidenceKind('vendor')).toBe(false);
    expect(isEvidenceKind(7)).toBe(false);
  });
});

describe('groupRefsByKind', () => {
  it('groups by kind and dedupes ids, so one query serves repeats', () => {
    const { byKind, invalid } = groupRefsByKind([
      `outcome:${UUID_A}`,
      `outcome:${UUID_A}`,
      `donation:${UUID_B}`,
    ]);
    expect([...(byKind.get('outcome') ?? [])]).toEqual([UUID_A]);
    expect([...(byKind.get('donation') ?? [])]).toEqual([UUID_B]);
    expect(invalid).toEqual([]);
  });

  it('collects unparseable refs instead of dropping them', () => {
    // A citation nobody can check must be reportable, not invisible.
    const { byKind, invalid } = groupRefsByKind(['garbage', `outcome:${UUID_A}`]);
    expect(invalid).toEqual(['garbage']);
    expect(byKind.size).toBe(1);
  });
});

describe('toEvidenceRecord', () => {
  it('maps value, label and unit off the descriptor', () => {
    const record = toEvidenceRecord(EVIDENCE_DESCRIPTORS.outcome, `outcome:${UUID_A}`, {
      id: UUID_A,
      metric_achieved: 412,
      metric_name: 'People served',
      metric_unit: 'people',
    });
    expect(record).toMatchObject({
      status: 'resolved',
      label: 'People served',
      value: 412,
      unit: 'people',
      labelSuppressed: false,
    });
  });

  it('SUPPRESSES the label of an anonymous donation', () => {
    // An anonymous gift quoted by name in a board report breaks what the donor
    // was promised. Enforced here so no caller can reach the name by accident.
    const record = toEvidenceRecord(EVIDENCE_DESCRIPTORS.donation, `donation:${UUID_B}`, {
      id: UUID_B,
      amount: 5000,
      donor_name: 'Jane Alvarez',
      currency: 'USD',
      is_anonymous: true,
    });
    expect(record).toMatchObject({ label: 'Anonymous donor', labelSuppressed: true, value: 5000 });
    expect(JSON.stringify(record)).not.toContain('Jane Alvarez');
  });

  it('keeps the donor name when the gift is not anonymous', () => {
    const record = toEvidenceRecord(EVIDENCE_DESCRIPTORS.donation, `donation:${UUID_B}`, {
      id: UUID_B,
      amount: 5000,
      donor_name: 'Jane Alvarez',
      currency: 'USD',
      is_anonymous: false,
    });
    expect(record).toMatchObject({ label: 'Jane Alvarez', labelSuppressed: false });
  });

  it('falls back when the label column is empty', () => {
    const record = toEvidenceRecord(EVIDENCE_DESCRIPTORS.program, `program:${UUID_A}`, {
      id: UUID_A,
      name: '   ',
      beneficiaries_served: 90,
    });
    expect(record).toMatchObject({ label: 'Program', value: 90 });
  });

  it('preserves a zero value rather than nulling it', () => {
    const record = toEvidenceRecord(EVIDENCE_DESCRIPTORS.program, `program:${UUID_A}`, {
      id: UUID_A,
      name: '食堂',
      beneficiaries_served: 0,
    });
    expect(record).toMatchObject({ value: 0 });
  });
});

describe('unresolvedRecord', () => {
  it('carries why, so a UI can say more than "missing"', () => {
    expect(unresolvedRecord('outcome:x', 'not-found')).toEqual({
      status: 'unresolved',
      ref: 'outcome:x',
      reason: 'not-found',
    });
  });
});
