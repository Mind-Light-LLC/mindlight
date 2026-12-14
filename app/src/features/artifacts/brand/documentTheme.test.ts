import { describe, expect, it } from 'vitest';

import {
  DOCUMENT_GROUND,
  DOCUMENT_INK,
  MIN_INK_CONTRAST,
  contrastRatio,
  darkenToContrast,
  parseHex,
  relativeLuminance,
  resolveDocumentTheme,
} from './documentTheme';

describe('parseHex', () => {
  it('reads both shorthand and full hex', () => {
    expect(parseHex('#fff')).toEqual([255, 255, 255]);
    expect(parseHex('87AE73')).toEqual([135, 174, 115]);
  });

  it('returns null rather than guessing at a non-colour', () => {
    // The value comes out of a jsonb column an org can write, so it is not
    // guaranteed to be a colour at all.
    for (const bad of ['', 'rebeccapurple', '#12345', 'url(evil)', '#gggggg']) {
      expect(parseHex(bad), bad).toBeNull();
    }
  });
});

describe('contrastRatio', () => {
  it('matches the WCAG extremes', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 1);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#3A7CA5', '#ffffff')).toBeCloseTo(contrastRatio('#ffffff', '#3A7CA5'), 9);
  });

  it('reports 1 for an unparseable colour, so a bad value never reads as passing', () => {
    expect(contrastRatio('not-a-colour', '#ffffff')).toBe(1);
  });
});

describe('relativeLuminance', () => {
  it('is 0 for black and 1 for white', () => {
    expect(relativeLuminance([0, 0, 0])).toBeCloseTo(0, 6);
    expect(relativeLuminance([255, 255, 255])).toBeCloseTo(1, 6);
  });
});

describe('darkenToContrast', () => {
  it('leaves a colour alone when it already reads on paper', () => {
    // Already ~8:1 on white; darkening it would be changing the org's colour
    // for no reason.
    const navy = '#123456';
    expect(contrastRatio(navy, DOCUMENT_GROUND)).toBeGreaterThan(MIN_INK_CONTRAST);
    expect(darkenToContrast(navy, DOCUMENT_GROUND, MIN_INK_CONTRAST)).toBe(navy);
  });

  it('darkens every selectable accent until it clears AA on paper', () => {
    // The five platform accents were picked to sit on a DARK profile
    // background. This is the case the whole function exists for.
    for (const accent of ['#87AE73', '#3A7CA5', '#E07A5F', '#9D8AA5', '#D4AF37']) {
      const ink = darkenToContrast(accent, DOCUMENT_GROUND, MIN_INK_CONTRAST);
      expect(contrastRatio(ink, DOCUMENT_GROUND), `${accent} -> ${ink}`).toBeGreaterThanOrEqual(
        MIN_INK_CONTRAST,
      );
    }
  });

  it('keeps the hue recognisable rather than collapsing to black', () => {
    // Scaling channels uniformly holds the ratios between them, so sage stays
    // green. An org has to still recognise its colour.
    const ink = darkenToContrast('#87AE73', DOCUMENT_GROUND, MIN_INK_CONTRAST);
    const [r, g, b] = parseHex(ink)!;
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(b);
  });

  it('falls back to document ink for a colour it cannot parse', () => {
    expect(darkenToContrast('nonsense', DOCUMENT_GROUND, MIN_INK_CONTRAST)).toBe(DOCUMENT_INK);
  });
});

describe('resolveDocumentTheme', () => {
  const org = { orgName: 'Narika' };

  it('prefers an explicit accentHex over the coarse enum', () => {
    const theme = resolveDocumentTheme({
      ...org,
      appearance: { accentHex: '#3A7CA5' },
      themeColor: 'coral',
    });
    expect(theme.accent).toBe('#3A7CA5');
  });

  it('falls back to the theme_color enum, then to the platform accent', () => {
    expect(resolveDocumentTheme({ ...org, themeColor: 'sage' }).accent).toBe('#87AE73');
    expect(resolveDocumentTheme(org).accent).toBe('#0ea5e9');
  });

  it('never inherits a profile background, whatever the org chose', () => {
    // The reason this module exists rather than reusing resolveOrgTheme: five of
    // six presets are dark gradients, and a board report is printed.
    const theme = resolveDocumentTheme({
      ...org,
      appearance: { backgroundPreset: 'midnight', backgroundImageUrl: 'https://x/y.jpg' },
    });
    expect(theme.ground).toBe(DOCUMENT_GROUND);
    expect(JSON.stringify(theme)).not.toContain('midnight');
    expect(JSON.stringify(theme)).not.toContain('gradient');
  });

  it('always yields a readable accentInk even for a pale accent', () => {
    const theme = resolveDocumentTheme({ ...org, appearance: { accentHex: '#D4AF37' } });
    expect(theme.accent).toBe('#D4AF37');
    expect(contrastRatio(theme.accentInk, theme.ground)).toBeGreaterThanOrEqual(MIN_INK_CONTRAST);
  });

  it('normalises a blank logo to null rather than an empty src', () => {
    expect(resolveDocumentTheme({ ...org, logoUrl: '   ' }).logoUrl).toBeNull();
    expect(resolveDocumentTheme({ ...org, logoUrl: null }).logoUrl).toBeNull();
  });

  it('survives a malformed appearance bag', () => {
    // jsonb, org-writable, and observed empty on plenty of rows.
    const theme = resolveDocumentTheme({ ...org, appearance: 'nope' as never });
    expect(theme.accent).toBe('#0ea5e9');
    expect(theme.fontBody).toContain('Manrope');
  });
});
