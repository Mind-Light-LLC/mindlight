import { describe, it, expect } from 'vitest';
import {
  classifyOperatingScale,
  scaleCeilingForRevenue,
  normalizeForTokens,
} from './operatingScaleClassifier';

describe('operating scale classifier', () => {
  describe('the failure that motivated this module', () => {
    it('does not send WORLD WAR II veterans to the global tier', () => {
      // Real row from the Los Angeles candidate pool. The previous keyword scan
      // matched the bare substring WORLD and rendered this from space.
      const v = classifyOperatingScale({
        name: 'U S MERCHANT MARINE VETERANS OF WORLD WAR II',
        city: 'San Pedro',
        revenue: 699_989,
      });
      expect(v.scale).not.toBe('global');
    });

    it('reads U S as a national token rather than ignoring it', () => {
      const v = classifyOperatingScale({
        name: 'U S MERCHANT MARINE VETERANS OF WORLD WAR II',
        revenue: 50_000_000, // large enough that the ceiling does not interfere
      });
      expect(v.scale).toBe('national');
      expect(v.rule).toBe('name.token.national');
    });

    it.each(['WORLD WAR', 'OLD WORLD', 'WORLD CLASS', 'NEW WORLD'])(
      'treats %s as a proper-noun fragment, not a scope token',
      (phrase) => {
        const v = classifyOperatingScale({ name: `THE ${phrase} SOCIETY OF PASADENA` });
        expect(v.scale).not.toBe('global');
      },
    );
  });

  describe('filed structure outranks name shape', () => {
    it('classifies a subordinate under a group ruling as local despite a national name', () => {
      const v = classifyOperatingScale({
        name: 'NATIONAL CHARITY LEAGUE INC LOS ANGELES CHAPTER',
        affiliationCode: '6',
        groupExemptionNumber: '2673',
        revenue: 900_000,
      });
      expect(v.scale).toBe('local');
      expect(v.rule).toBe('irs.affiliation.subordinate');
      expect(v.rationale).toContain('2673');
    });

    it('classifies the central organization of a group ruling as national', () => {
      const v = classifyOperatingScale({
        name: 'SOME PARENT BODY',
        affiliationCode: '1',
        groupExemptionNumber: '1234',
        revenue: 20_000_000,
      });
      expect(v.scale).toBe('national');
      expect(v.rule).toBe('irs.affiliation.central');
    });

    it('ignores an affiliation code when there is no group exemption number', () => {
      const v = classifyOperatingScale({
        name: 'INDEPENDENT COMMUNITY GROUP',
        affiliationCode: '6',
        groupExemptionNumber: '0000',
      });
      expect(v.rule).toBe('default.local');
    });
  });

  describe('NTEE major group Q', () => {
    it('treats international and foreign affairs as global when revenue supports it', () => {
      const v = classifyOperatingScale({
        name: 'PACIFIC COUNCIL',
        nteeCode: 'Q23',
        revenue: 12_000_000,
      });
      expect(v.scale).toBe('global');
      expect(v.rule).toBe('ntee.major.q');
    });
  });

  describe('the revenue ceiling only ever demotes', () => {
    it('caps a small international organization at regional', () => {
      // Landmine Relief Fund: genuinely works overseas, and still should not compete
      // for one of 100 slots on the opening view of a Los Angeles map.
      const v = classifyOperatingScale({
        name: 'LANDMINE RELIEF FUND',
        nteeCode: 'Q33',
        revenue: 573_685,
      });
      expect(v.scale).toBe('regional');
      expect(v.ceilingApplied).toBe(true);
      expect(v.rationale).toContain('573,685');
    });

    it('caps a mid-size international organization at national', () => {
      const v = classifyOperatingScale({
        name: 'GLOBAL SOMETHING',
        revenue: 2_500_000,
      });
      expect(v.scale).toBe('national');
      expect(v.ceilingApplied).toBe(true);
    });

    it('never promotes a local organization because it is rich', () => {
      const v = classifyOperatingScale({
        name: 'PASADENA COMMUNITY FOUNDATION',
        city: 'Pasadena',
        revenue: 400_000_000,
      });
      expect(v.scale).toBe('local');
      expect(v.ceilingApplied).toBe(false);
    });

    it('applies no ceiling when revenue is unknown', () => {
      expect(scaleCeilingForRevenue(null)).toBe('global');
      expect(scaleCeilingForRevenue(undefined)).toBe('global');
      expect(scaleCeilingForRevenue(0)).toBe('global');
    });

    it('maps revenue to the right ceiling', () => {
      expect(scaleCeilingForRevenue(999_999)).toBe('regional');
      expect(scaleCeilingForRevenue(1_000_000)).toBe('national');
      expect(scaleCeilingForRevenue(4_999_999)).toBe('national');
      expect(scaleCeilingForRevenue(5_000_000)).toBe('global');
    });
  });

  describe('campus-based institutions are not promoted by their curriculum name', () => {
    // These three were the entire remaining global false-positive class when the
    // classifier was run across the 3,281-organization Los Angeles pool.
    it.each([
      ['GOETHE INTERNATIONAL CHARTER SCHOOLS', 6_838_646],
      ['SANTA CLARITA VALLEY INTERNATIONAL SCHOOL', 8_959_830],
      ['UC ACADEMY INTERNATIONAL INC', 12_920_959],
    ])('does not render %s from space', (name, revenue) => {
      const v = classifyOperatingScale({ name, revenue });
      expect(v.scale).not.toBe('global');
      expect(v.scale).not.toBe('national');
    });

    it('caps a school by NTEE B2x even without a giveaway word in the name', () => {
      const v = classifyOperatingScale({
        name: 'GLOBAL LEARNING INSTITUTE',
        nteeCode: 'B24',
        revenue: 40_000_000,
      });
      expect(v.scale).toBe('regional');
      expect(v.rule).toContain('ceiling.sitebound');
    });

    it('leaves filed evidence alone rather than capping it', () => {
      // A central organization of a school group ruling may legitimately be national.
      const v = classifyOperatingScale({
        name: 'SOME ACADEMY CENTRAL BODY',
        affiliationCode: '1',
        groupExemptionNumber: '5555',
        revenue: 30_000_000,
      });
      expect(v.scale).toBe('national');
      expect(v.ceilingApplied).toBe(false);
    });

    it('still lets a genuinely international organization through', () => {
      const v = classifyOperatingScale({ name: 'ZOE INTERNATIONAL', revenue: 6_911_704 });
      expect(v.scale).toBe('global');
    });
  });

  describe('a name anchored to its own city cannot be global', () => {
    it('caps International Institute of Los Angeles at regional', () => {
      const v = classifyOperatingScale({
        name: 'INTERNATIONAL INSTITUTE OF LOS ANGELES',
        city: 'Los Angeles',
        revenue: 31_480_184,
      });
      expect(v.scale).toBe('regional');
      expect(v.rule).toContain('ceiling.cityanchored');
      expect(v.rationale).toContain('Los Angeles');
    });

    it('leaves an international organization that does not name a city alone', () => {
      const v = classifyOperatingScale({
        name: 'INTERNATIONAL MEDICAL CORPS',
        city: 'Los Angeles',
        revenue: 235_323_065,
      });
      expect(v.scale).toBe('global');
      expect(v.ceilingApplied).toBe(false);
    });
  });

  describe('name shape', () => {
    it('reads Greater as regional', () => {
      const v = classifyOperatingScale({
        name: 'GREATER LOS ANGELES ZOO ASSOCIATION',
        revenue: 20_000_000,
      });
      expect(v.scale).toBe('regional');
    });

    it('reads an organization named after its own city as local', () => {
      const v = classifyOperatingScale({
        name: 'PASADENA HUMANE SOCIETY',
        city: 'Pasadena',
        revenue: 15_000_000,
      });
      expect(v.scale).toBe('local');
      expect(v.rule).toBe('name.matches.city');
    });

    it('defaults to local with a stated reason rather than a silent fallback', () => {
      const v = classifyOperatingScale({ name: 'ST MARYS CENTER' });
      expect(v.scale).toBe('local');
      expect(v.rule).toBe('default.local');
      expect(v.rationale.length).toBeGreaterThan(20);
    });
  });

  describe('every verdict is auditable', () => {
    it('always returns a non-empty rule and rationale', () => {
      const samples = [
        { name: 'AIDS HEALTHCARE FOUNDATION', revenue: 2_193_782_492 },
        { name: '', revenue: null },
        { name: 'JEWISH WORLD WATCH', revenue: 619_378 },
        { name: 'THREE ANGELS CHILDRENS RELIEF INCORPORATED', revenue: 704_392 },
      ];
      for (const s of samples) {
        const v = classifyOperatingScale(s);
        expect(v.rule).toBeTruthy();
        expect(v.rationale).toBeTruthy();
        expect(['global', 'national', 'regional', 'local']).toContain(v.scale);
      }
    });

    it('is deterministic', () => {
      const e = { name: 'GREATER LOS ANGELES COUNCIL', revenue: 3_000_000, city: 'Los Angeles' };
      expect(classifyOperatingScale(e)).toEqual(classifyOperatingScale(e));
    });
  });

  describe('normalizeForTokens', () => {
    it('collapses punctuation so U.S.A. and U S A tokenize alike', () => {
      expect(normalizeForTokens('U.S.A. Foundation')).toBe('U S A FOUNDATION');
      expect(normalizeForTokens('  Multi   Space--Name ')).toBe('MULTI SPACE NAME');
      expect(normalizeForTokens(null)).toBe('');
    });
  });
});
