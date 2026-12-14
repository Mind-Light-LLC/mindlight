// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { resolveCanonicalDocxStyleProfile } from './styleResolver';
import { DEFAULT_CANONICAL_DOCX_STYLE_PROFILE, type CanonicalDocxDocument } from './types';

function makeBaseDoc(overrides: Partial<CanonicalDocxDocument> = {}): CanonicalDocxDocument {
  return {
    schemaVersion: 1,
    archetype: 'formal_letter_loi',
    issuer: {
      displayName: 'Harbor Aid',
      accentHex: '#1e40af',
    },
    meta: {
      title: 'Letter of Inquiry',
      preparedDate: '2026-12-09',
      zeroFingerprint: true,
      includeVerificationSeal: false,
      draftWatermark: false,
    },
    blocks: [],
    attachments: [],
    workspaceDiagnostics: {
      blockedLabels: [],
      unrecordedFields: [],
      warnings: [],
    },
    ...overrides,
  };
}

describe('resolveCanonicalDocxStyleProfile', () => {
  it('inherits defaults alongside document zeroFingerprint and issuer accentHex', () => {
    const doc = makeBaseDoc();
    const profile = resolveCanonicalDocxStyleProfile(doc);

    expect(profile.pageSize).toBe(DEFAULT_CANONICAL_DOCX_STYLE_PROFILE.pageSize);
    expect(profile.marginsPt).toEqual(DEFAULT_CANONICAL_DOCX_STYLE_PROFILE.marginsPt);
    expect(profile.typography).toEqual(DEFAULT_CANONICAL_DOCX_STYLE_PROFILE.typography);
    expect(profile.typography.headingScale).not.toBe(
      DEFAULT_CANONICAL_DOCX_STYLE_PROFILE.typography.headingScale,
    );
    expect(profile.palette.accentHex).toBe('#1e40af');
    expect(profile.zeroFingerprint).toBe(true);
  });

  it('merges partial style overrides and preserves issuer accent when palette omits accentHex', () => {
    const doc = makeBaseDoc();
    const customScale: [number, number, number] = [1.8, 1.4, 1.15];
    const profile = resolveCanonicalDocxStyleProfile(doc, {
      pageSize: 'a4',
      marginsPt: { left: 54, right: 54 },
      typography: {
        headingFamily: 'Garamond',
        baseSizePt: 12,
        headingScale: customScale,
      },
      letterheadLayout: {
        logoAlignment: 'center',
        pageNumberStyle: 'numeric_only',
        showFirstPageRule: false,
      },
      palette: {
        inkHex: '#222222',
      },
      tableStyle: 'tinted_header',
      zeroFingerprint: false,
    });

    customScale[0] = 9.9;

    expect(profile.pageSize).toBe('a4');
    expect(profile.marginsPt).toEqual({ top: 72, right: 54, bottom: 72, left: 54 });
    expect(profile.typography.headingFamily).toBe('Garamond');
    expect(profile.typography.bodyFamily).toBe('Georgia');
    expect(profile.typography.baseSizePt).toBe(12);
    expect(profile.typography.headingScale).toEqual([1.8, 1.4, 1.15]);
    expect(profile.letterheadLayout.logoAlignment).toBe('center');
    expect(profile.letterheadLayout.pageNumberStyle).toBe('numeric_only');
    expect(profile.letterheadLayout.showFirstPageRule).toBe(false);
    expect(profile.palette.inkHex).toBe('#222222');
    expect(profile.palette.accentHex).toBe('#1e40af');
    expect(profile.tableStyle).toBe('tinted_header');
    expect(profile.zeroFingerprint).toBe(false);
  });

  it('allows explicit null accentHex override to clear the issuer accent color', () => {
    const doc = makeBaseDoc();
    const cleared = resolveCanonicalDocxStyleProfile(doc, {
      palette: { accentHex: null },
    });
    expect(cleared.palette.accentHex).toBeNull();

    const noIssuerAccent = resolveCanonicalDocxStyleProfile(
      makeBaseDoc({ issuer: { displayName: 'Harbor Aid', accentHex: null } }),
    );
    expect(noIssuerAccent.palette.accentHex).toBeNull();
  });
});
