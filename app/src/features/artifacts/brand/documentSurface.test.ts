import { describe, expect, it } from 'vitest';

import { documentThemeStyle, formatReportingPeriod, mastheadModel } from './documentSurface';
import { resolveDocumentTheme } from './documentTheme';

const theme = resolveDocumentTheme({
  orgName: 'Narika',
  logoUrl: 'https://example.test/logo.png',
  appearance: { accentHex: '#87AE73', fontPairing: 'editorial' },
});

describe('documentThemeStyle', () => {
  it('emits the document variables, not the profile ones', () => {
    // Both can be live on the same page when a document renders inside the
    // workspace, so the namespaces must not collide.
    const style = documentThemeStyle(theme);
    expect(Object.keys(style).every((k) => k.startsWith('--doc-'))).toBe(true);
    expect(style['--doc-accent']).toBe('#87AE73');
    expect(style['--doc-font-heading']).toContain('Georgia');
  });

  it('carries the readable ink separately from the accent', () => {
    expect(documentThemeStyle(theme)['--doc-accent-ink']).not.toBe('#87AE73');
  });
});

describe('formatReportingPeriod', () => {
  const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

  it('collapses the year when both ends share one', () => {
    expect(formatReportingPeriod({ start: utc(2026, 6, 1), end: utc(2026, 8, 30) })).toBe(
      'July 1 to September 30, 2026',
    );
  });

  it('keeps both years when the window crosses one', () => {
    expect(formatReportingPeriod({ start: utc(2025, 9, 1), end: utc(2026, 8, 30) })).toBe(
      'October 1, 2025 to September 30, 2026',
    );
  });

  it('reads dates in UTC so a quarter end does not slip a day', () => {
    // The bug this pins: a period ending 30 September rendering as 29 September
    // for a director reading in Los Angeles.
    expect(formatReportingPeriod({ start: utc(2026, 6, 1), end: utc(2026, 8, 30) })).toContain(
      'September 30',
    );
  });

  it('refuses a backwards or invalid window rather than printing nonsense', () => {
    expect(formatReportingPeriod({ start: utc(2026, 8, 30), end: utc(2026, 6, 1) })).toBeNull();
    expect(formatReportingPeriod({ start: new Date('nope'), end: utc(2026, 6, 1) })).toBeNull();
  });
});

describe('mastheadModel', () => {
  it('carries whose organisation, which document, and which period', () => {
    const model = mastheadModel({
      theme,
      documentTitle: 'Board report',
      period: { start: new Date(Date.UTC(2026, 6, 1)), end: new Date(Date.UTC(2026, 8, 30)) },
    });
    expect(model.orgName).toBe('Narika');
    expect(model.documentTitle).toBe('Board report');
    expect(model.periodLabel).toBe('July 1 to September 30, 2026');
    expect(model.logoUrl).toBe('https://example.test/logo.png');
  });

  it('has a null period label when the document covers no window', () => {
    expect(mastheadModel({ theme, documentTitle: 'Meeting minutes' }).periodLabel).toBeNull();
  });
});
