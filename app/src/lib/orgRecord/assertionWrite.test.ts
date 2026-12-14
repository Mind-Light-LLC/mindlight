import { describe, expect, it } from 'vitest';
import { computeAssertionContentHash, createOrgAssertionsOps } from './assertionWrite';

describe('assertionWrite', () => {
  it('computes deterministic SHA-256 hashes regardless of nested key order', async () => {
    const base = {
      nonprofitId: 'np-1',
      entityDomain: 'identity',
      fieldKey: 'identity.legal_form',
      valueScalar: 'US-CA:public_benefit_corp',
      validFrom: '2026-01-01T00:00:00.000Z',
      sourceSystem: 'mindlight',
      sourceRecordId: null,
    };
    const a = await computeAssertionContentHash({
      ...base,
      valueStructured: { z: 1, n: { b: 2, a: 1 } },
    });
    const b = await computeAssertionContentHash({
      ...base,
      valueStructured: { n: { a: 1, b: 2 }, z: 1 },
    });
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).toBe(b);
  });

  it('returns explicit error when Supabase client is unavailable', async () => {
    const ops = createOrgAssertionsOps({});
    const w = await ops.recordFact({
      nonprofitId: 'np-1',
      entityDomain: 'identity',
      fieldKey: 'identity.legal_form',
      valueScalar: 'US-CA:public_benefit_corp',
    });
    const c = await ops.closeFact({
      nonprofitId: 'np-1',
      entityDomain: 'identity',
      fieldKey: 'identity.tax_status@US-CA',
    });
    expect(w.error?.message).toBe('Supabase client unavailable');
    expect(c.error?.message).toBe('Supabase client unavailable');
  });
});
