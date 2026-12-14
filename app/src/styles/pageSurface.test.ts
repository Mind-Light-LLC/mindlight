import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SURFACE, pageSurface, pageSurfaceAlpha, surfaceNameFor } from './pageSurface';

describe('pageSurface', () => {
  it('defaults every route to vellum', () => {
    expect(surfaceNameFor('/privacy')).toBe('vellum');
    expect(surfaceNameFor('/privacy-policy')).toBe('vellum');
    expect(surfaceNameFor('/terms')).toBe('vellum');
    expect(surfaceNameFor('/anything-new')).toBe('vellum');
    expect(pageSurface('/privacy-policy')).toBe('#F5F5F0');
  });

  it('honors routes that opt into another surface', () => {
    expect(surfaceNameFor('/meet-phil')).toBe('parchment');
    expect(pageSurface('/meet-phil')).toBe('#F5F0E6');
    for (const path of [
      '/product/grants',
      '/product/donors',
      '/product/programs',
      '/product/finances',
    ]) {
      expect(surfaceNameFor(path)).toBe('paper');
      expect(pageSurface(path)).toBe('#FAF6EA');
    }
  });

  it('produces an rgba of the same surface for the navbar open state', () => {
    expect(pageSurfaceAlpha('/privacy-policy', 0.98)).toBe('rgba(245, 245, 240, 0.98)');
    expect(pageSurfaceAlpha('/meet-phil', 0.98)).toBe('rgba(245, 240, 230, 0.98)');
  });
});

/**
 * The seam this module exists to prevent came from a hex literal copied into a
 * page. Fail the build if one comes back, so the navbar and the page under it
 * cannot drift apart again.
 */
describe('no hardcoded surface hexes', () => {
  const GUARDED = [
    'src/components/ui/layout/Navbar.tsx',
    'src/components/LegalPage.tsx',
    'src/features/marketing/privacy-standards/privacyStandardsStyles.ts',
  ];

  const surfaceHexes = Object.values(SURFACE);

  /** Comments may name a color while describing it; only real values count. */
  const stripComments = (source: string): string =>
    source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

  it.each(GUARDED)('%s reads the surface from pageSurface.ts', (relPath) => {
    const source = stripComments(
      readFileSync(resolve(process.cwd(), relPath), 'utf8'),
    ).toUpperCase();
    const found = surfaceHexes.filter((hex) => source.includes(hex.toUpperCase()));
    expect(
      found,
      `${relPath} hardcodes ${found.join(', ')}. Import pageSurface/pageSurfaceAlpha from @styles/pageSurface instead.`,
    ).toEqual([]);
  });
});
