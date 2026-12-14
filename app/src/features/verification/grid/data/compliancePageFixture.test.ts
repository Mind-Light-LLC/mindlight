import { describe, expect, it } from 'vitest';
import { readOf } from './compliancePageData';
import { compliancePageFixture } from './compliancePageFixture';

describe('compliancePageFixture', () => {
  it('is a ready page whose posture the engine itself summarised', () => {
    const page = compliancePageFixture();
    expect(page.reads).toEqual({
      obligations: readOf(false, null),
      listing: readOf(false, null),
      orgRecord: readOf(false, null),
    });
    expect(page.posture?.counts).toMatchObject({ met: 5, unmet: 1, unknown: 3 });
    expect(page.posture?.coverage).toMatchObject({ judged: 6, total: 9 });
    expect(page.orgRecordVisible).toBe(true);
    expect(page.bodies).toBeNull();
  });

  it('returns a fresh copy each call and applies overrides', () => {
    expect(compliancePageFixture().orgFacts).not.toBe(compliancePageFixture().orgFacts);
    expect(compliancePageFixture({ orgVerified: true }).orgVerified).toBe(true);
  });
});
