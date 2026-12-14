import { describe, expect, it } from 'vitest';
import { accentCta, contrastWithWhite, whiteSafeFill } from './accentCta';
import { ink, surface, workspaceAccent } from './palette';

/** The four accents the quick-fact row actually uses, from DASHBOARD_TAB_ACCENTS. */
const CHIP_ACCENTS = {
  programs: '#059669',
  campaigns: '#2563EB',
  grants: '#9B59B6',
  financials: '#22c55e',
} as const;

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const channel = (value: number): number => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const la = relativeLuminance(rgb(a));
  const lb = relativeLuminance(rgb(b));
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

describe('whiteSafeFill', () => {
  // The whole point: filling literally with the accent put a white glyph on
  // #22c55e at 2.28:1, under the 3:1 WCAG bar for non-text graphics, on the very
  // chip whose legibility was reported.
  it('gives every chip a white glyph that clears the 4.5:1 text bar', () => {
    Object.entries(CHIP_ACCENTS).forEach(([name, accent]) => {
      const measured = contrastWithWhite(rgb(whiteSafeFill(accent)));
      expect(measured, `${name} (${accent})`).toBeGreaterThanOrEqual(4.5);
    });
  });

  it('clears the 3:1 icon bar with room to spare, including the reported chip', () => {
    expect(contrastWithWhite(rgb(whiteSafeFill('#22c55e')))).toBeGreaterThan(3);
  });

  it('leaves an accent alone when white already reads on it', () => {
    // campaigns 5.17:1 and grants 4.67:1 need no help; darkening them anyway
    // would flatten the row into four near-identical squares.
    expect(whiteSafeFill('#2563EB')).toBe('#2563EB');
    expect(whiteSafeFill('#9B59B6')).toBe('#9B59B6');
  });

  it('darkens only the accents that need it', () => {
    expect(whiteSafeFill('#22c55e')).not.toBe('#22c55e');
    expect(whiteSafeFill('#059669')).not.toBe('#059669');
  });

  it('keeps the darkened fill recognizably the same hue', () => {
    // Same channel ordering (g > r, g > b for the greens) means it still reads
    // as that tab's color rather than a generic dark chip.
    const [r, g, b] = rgb(whiteSafeFill('#22c55e'));
    expect(g).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(b);
  });

  it('passes through anything that is not a readable hex', () => {
    expect(whiteSafeFill('var(--ml-color-accent-gold)')).toBe('var(--ml-color-accent-gold)');
    expect(whiteSafeFill('')).toBe('');
  });

  it('accepts shorthand hex', () => {
    expect(contrastWithWhite(rgb(whiteSafeFill('#2c5')))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('accentCta', () => {
  it('gives every workspace accent a label that clears the 4.5:1 text bar', () => {
    Object.entries(workspaceAccent).forEach(([name, accent]) => {
      const cta = accentCta(accent);
      expect(cta, name).not.toBeNull();
      expect(contrast(cta!.fill, cta!.ink), `${name} (${accent})`).toBeGreaterThanOrEqual(4.5);
    });
  });

  it('keeps the EXACT nav colour wherever an ink reads on it', () => {
    // This is the property the change is for: the Programs button should be the
    // Programs nav emerald, not an approximation of it. White fails there
    // (3.77:1) so the ink flips to dark rather than the fill being darkened.
    expect(accentCta(workspaceAccent.programs)).toMatchObject({
      fill: '#059669',
      ink: ink[900],
    });
    expect(accentCta(workspaceAccent.grants)).toMatchObject({
      fill: workspaceAccent.grants,
      ink: surface.raised,
    });
  });

  it('darkens the fill only when NEITHER ink reads on the accent', () => {
    // Team (#6366f1) is the one: 4.46:1 white, 4.26:1 dark, so it is the single
    // accent that cannot be shipped at full strength.
    const team = accentCta(workspaceAccent.team);
    expect(team!.fill).not.toBe(workspaceAccent.team);
    expect(team!.ink).toBe(surface.raised);
    expect(contrast(team!.fill, team!.ink)).toBeGreaterThanOrEqual(4.5);
  });

  it('returns null for anything that is not a hex colour', () => {
    // A caller passing a CSS variable must fall back to its own default rather
    // than emitting `background: var(--x)` into a property expecting a colour.
    expect(accentCta('var(--ml-color-accent-gold)')).toBeNull();
    expect(accentCta('')).toBeNull();
    expect(accentCta(null)).toBeNull();
    expect(accentCta(undefined)).toBeNull();
  });

  it('tints the secondary hairline from the same accent', () => {
    expect(accentCta('#059669')!.borderSoft).toBe('rgba(5, 150, 105, 0.35)');
  });
});
