import { describe, expect, it } from 'vitest';
import { assertRestrictedAttribution } from './restrictedAttributionGuard';

describe('assertRestrictedAttribution', () => {
  it('allows when no grant is set', () => {
    expect(assertRestrictedAttribution({ programId: 'p1' }).ok).toBe(true);
  });

  it('allows matching grant.program_id', () => {
    const r = assertRestrictedAttribution({
      grantId: 'g1',
      programId: 'p1',
      grantProgramId: 'p1',
    });
    expect(r.ok).toBe(true);
  });

  it('blocks mismatched program without override', () => {
    const r = assertRestrictedAttribution({
      grantId: 'g1',
      programId: 'p2',
      grantProgramId: 'p1',
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('PROGRAM_NOT_ALLOWED');
  });

  it('allows override with reason and actor', () => {
    const r = assertRestrictedAttribution({
      grantId: 'g1',
      programId: 'p2',
      grantProgramId: 'p1',
      overrideReason: 'Board approved reclass',
      overrideBy: 'user-1',
    });
    expect(r.ok).toBe(true);
  });

  it('uses allocation allow-list when present', () => {
    expect(
      assertRestrictedAttribution({
        grantId: 'g1',
        programId: 'p2',
        grantProgramId: 'p1',
        allowedProgramIds: ['p2', 'p3'],
      }).ok,
    ).toBe(true);
    expect(
      assertRestrictedAttribution({
        grantId: 'g1',
        programId: 'p9',
        allowedProgramIds: ['p2', 'p3'],
      }).ok,
    ).toBe(false);
  });
});
