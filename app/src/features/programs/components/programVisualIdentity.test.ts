import { describe, expect, it } from 'vitest';
import {
  Backpack,
  Brain,
  GraduationCap,
  HandHeart,
  Handshake,
  Layers,
  Sun,
  Utensils,
} from 'lucide-react';
import { PROGRAM_BRAND_RAMPS, resolveProgramVisualIdentity } from './programVisualIdentity';

describe('resolveProgramVisualIdentity', () => {
  it('gives every current Stars program a distinct ramp and a type-specific glyph', () => {
    const fixtures: Array<[string, unknown]> = [
      ['Mentoring', Handshake],
      ['After School', Backpack],
      ['College Support', GraduationCap],
      ['Counseling', Brain],
      ['Wellness', HandHeart],
      ['Summer Enrichment', Sun],
    ];

    const identities = fixtures.map(([name, ExpectedIcon]) => {
      const identity = resolveProgramVisualIdentity({ name });
      expect(identity.Icon, `${name} glyph`).toBe(ExpectedIcon);
      return identity;
    });

    const rampIndexes = new Set(identities.map((i) => i.rampIndex));
    expect(rampIndexes.size).toBe(fixtures.length);
  });

  it('is deterministic and normalizes name case and whitespace', () => {
    const a = resolveProgramVisualIdentity({ name: 'After School' });
    const b = resolveProgramVisualIdentity({ name: '  after   SCHOOL ' });
    expect(a.background).toBe(b.background);
    expect(a.rampIndex).toBe(b.rampIndex);
  });

  it('keys the ramp on the program id when the name is missing', () => {
    const a = resolveProgramVisualIdentity({ programId: 'prog-123' });
    const b = resolveProgramVisualIdentity({ programId: 'prog-123' });
    expect(a.background).toBe(b.background);
  });

  it('lets an explicit gradient color win over the hashed ramp', () => {
    const identity = resolveProgramVisualIdentity({
      name: 'Mentoring',
      color: 'linear-gradient(90deg, #111111, #222222)',
    });
    expect(identity.background).toBe('linear-gradient(90deg, #111111, #222222)');
  });

  it('turns an explicit bare hex into a gradient that keeps the hex', () => {
    const identity = resolveProgramVisualIdentity({ name: 'Mentoring', color: '#123456' });
    expect(identity.background).toContain('#123456');
    expect(identity.background).toMatch(/^linear-gradient\(/);
  });

  it('ignores junk colors and still emits a valid ramp', () => {
    const identity = resolveProgramVisualIdentity({ name: 'Mentoring', color: '{{junk}}' });
    const [from, to] = PROGRAM_BRAND_RAMPS[identity.rampIndex];
    expect(identity.background).toBe(`linear-gradient(135deg, ${from}, ${to})`);
  });

  it('falls back to the wizard category glyph when the name is opaque', () => {
    const identity = resolveProgramVisualIdentity({ name: 'Project Phoenix', category: 'food' });
    expect(identity.Icon).toBe(Utensils);
  });

  it('never throws on all-null input and lands on the neutral glyph', () => {
    const identity = resolveProgramVisualIdentity({});
    expect(identity.Icon).toBe(Layers);
    expect(identity.rampIndex).toBe(0);
    expect(identity.background).toMatch(/^linear-gradient\(/);
  });
});
