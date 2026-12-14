import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DOCUMENT_STYLE_PROFILE,
  STANDARD_GRANT_MARGIN_PT,
  applyFunderFormatOverrides,
  parseDocumentStyleProfile,
  resolveOrgDocumentStyleProfile,
} from './documentStyleProfile';
import { letterheadFrom } from './reportStandards';

describe('DEFAULT_DOCUMENT_STYLE_PROFILE', () => {
  it('defaults to 1-inch (72pt) grant margins, classic #14110b ink on #ffffff paper, null accent, and zeroFingerprint true', () => {
    expect(STANDARD_GRANT_MARGIN_PT).toBe(72);
    expect(DEFAULT_DOCUMENT_STYLE_PROFILE.pageSize).toBe('letter');
    expect(DEFAULT_DOCUMENT_STYLE_PROFILE.marginsPt).toEqual({
      top: 72,
      right: 72,
      bottom: 72,
      left: 72,
    });
    expect(DEFAULT_DOCUMENT_STYLE_PROFILE.palette).toEqual({
      paperHex: '#ffffff',
      inkHex: '#14110b',
      mutedInkHex: '#5c5b55',
      ruleHex: '#d9d6cd',
      accentHex: null,
    });
    expect(DEFAULT_DOCUMENT_STYLE_PROFILE.zeroFingerprint).toBe(true);
  });
});

describe('parseDocumentStyleProfile and resolveOrgDocumentStyleProfile', () => {
  it('never leaks Mind Light platform gold (#8b6c2f / #9a7420) when unconfirmed or unconfigured', () => {
    const empty = parseDocumentStyleProfile({});
    expect(empty.palette.accentHex).toBeNull();

    const leakedGold = parseDocumentStyleProfile({
      palette: { accentHex: '#8b6c2f' },
    });
    expect(leakedGold.palette.accentHex).toBeNull();

    const leakedAltGold = parseDocumentStyleProfile({
      palette: { accentHex: '#9a7420' },
    });
    expect(leakedAltGold.palette.accentHex).toBeNull();
  });

  it('adopts an explicit org theme_color or a human-confirmed extracted brand color', () => {
    const fromOrgTheme = resolveOrgDocumentStyleProfile({
      letterhead: letterheadFrom({ name: 'Narika', theme_color: '#1e3a8a' }),
    });
    expect(fromOrgTheme.palette.accentHex).toBe('#1e3a8a');

    const fromConfirmedProfile = resolveOrgDocumentStyleProfile({
      profile: {
        status: 'confirmed',
        confirmed_at: '2026-12-09T18:00:00Z',
        style_tokens: {
          pageSize: 'a4',
          marginsPt: { top: 54, right: 64, bottom: 54, left: 64 },
          typography: {
            headingFamily: 'Helvetica',
            bodyFamily: 'Times New Roman',
            baseSizePt: 12,
            lineHeight: 1.5,
          },
          letterheadLayout: {
            logoAlignment: 'center',
            pageNumberStyle: 'omit_first_page',
          },
          palette: { accentHex: '#14532d' },
          tableStyle: 'minimal_rules',
        },
      },
    });
    expect(fromConfirmedProfile.pageSize).toBe('a4');
    expect(fromConfirmedProfile.marginsPt).toEqual({ top: 54, right: 64, bottom: 54, left: 64 });
    expect(fromConfirmedProfile.typography.headingFamily).toBe('Helvetica');
    expect(fromConfirmedProfile.typography.bodyFamily).toBe('Times New Roman');
    expect(fromConfirmedProfile.typography.baseSizePt).toBe(12);
    expect(fromConfirmedProfile.letterheadLayout.logoAlignment).toBe('center');
    expect(fromConfirmedProfile.letterheadLayout.pageNumberStyle).toBe('omit_first_page');
    expect(fromConfirmedProfile.palette.accentHex).toBe('#14532d');
    expect(fromConfirmedProfile.tableStyle).toBe('minimal_rules');
  });

  it('ignores unconfirmed draft_review profiles on export unless allowDraftPreview is explicitly true', () => {
    const draftRecord = {
      status: 'draft_review',
      confirmed_at: null,
      style_tokens: {
        typography: { bodyFamily: 'Calibri', baseSizePt: 10 },
        palette: { accentHex: '#0f766e' },
      },
    };
    const exportResolved = resolveOrgDocumentStyleProfile({ profile: draftRecord });
    expect(exportResolved.typography.bodyFamily).toBe('Georgia');
    expect(exportResolved.typography.baseSizePt).toBe(11);
    expect(exportResolved.palette.accentHex).toBeNull();

    const previewResolved = resolveOrgDocumentStyleProfile({
      profile: draftRecord,
      allowDraftPreview: true,
    });
    expect(previewResolved.typography.bodyFamily).toBe('Calibri');
    expect(previewResolved.typography.baseSizePt).toBe(10);
    expect(previewResolved.palette.accentHex).toBe('#0f766e');
  });
});

describe('applyFunderFormatOverrides', () => {
  it('clamps font size, margins, line spacing, and required typeface to funder RFP floors and records notes', () => {
    const house = parseDocumentStyleProfile({
      marginsPt: { top: 54, right: 72, bottom: 48, left: 54 },
      typography: {
        headingFamily: 'Georgia',
        bodyFamily: 'Georgia',
        baseSizePt: 10.5,
        lineHeight: 1.15,
      },
    });

    const result = applyFunderFormatOverrides(house, {
      maxPages: 10,
      minFontPt: 12,
      requiredFontFamily: 'Times New Roman',
      minMarginPt: 72,
      lineSpacingFloor: 1.5,
      sectionWordLimits: { 'Statement of Need': 500, 'Project Design': 750 },
    });

    expect(result.style.typography.headingFamily).toBe('Times New Roman');
    expect(result.style.typography.bodyFamily).toBe('Times New Roman');
    expect(result.style.typography.baseSizePt).toBe(12);
    expect(result.style.typography.lineHeight).toBe(1.5);
    expect(result.style.marginsPt).toEqual({ top: 72, right: 72, bottom: 72, left: 72 });
    expect(result.maxPages).toBe(10);
    expect(result.sectionWordLimits).toEqual({
      'Statement of Need': 500,
      'Project Design': 750,
    });
    expect(result.overrideNotes).toHaveLength(4);
    expect(result.overrideNotes.join(' ')).toContain('Times New Roman');
    expect(result.overrideNotes.join(' ')).toContain('12pt');
    expect(result.overrideNotes.join(' ')).toContain('top, bottom, left');
    expect(result.overrideNotes.join(' ')).toContain('1.5');
    // Input style is never mutated
    expect(house.typography.baseSizePt).toBe(10.5);
    expect(house.marginsPt.top).toBe(54);
  });

  it('leaves compliant house styles untouched with zero override notes', () => {
    const house = parseDocumentStyleProfile({
      marginsPt: { top: 72, right: 72, bottom: 72, left: 72 },
      typography: {
        headingFamily: 'Times New Roman',
        bodyFamily: 'Times New Roman',
        baseSizePt: 12,
        lineHeight: 2.0,
      },
    });

    const result = applyFunderFormatOverrides(house, {
      minFontPt: 11,
      requiredFontFamily: 'Times New Roman',
      minMarginPt: 72,
      lineSpacingFloor: 1.5,
    });

    expect(result.overrideNotes).toEqual([]);
    expect(result.style.typography.baseSizePt).toBe(12);
    expect(result.style.typography.lineHeight).toBe(2.0);
  });
});
