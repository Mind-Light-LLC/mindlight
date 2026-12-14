import { describe, it, expect, vi } from 'vitest';

import {
  fmt,
  fmtDate,
  fmtDateShort,
  GOLD,
  DARK,
  GRAY,
  LIGHT_GRAY,
  GREEN,
  RED,
  WHITE,
  BG_LIGHT,
  MARGIN,
  createDoc,
  addPageHeader,
  addIssuerLetterhead,
  addVerificationSealFooter,
  addLine,
  addFooter,
  checkPageBreak,
  writeBlock,
  sectionHeader,
  tableHeader,
  sha256HexSync,
} from './pdfHelpers';
import { letterheadFrom } from './reportStandards';

// ===========================================================================
// PDF HELPERS - UNIT TESTS
// ===========================================================================

describe('pdfHelpers', () => {
  describe('color constants', () => {
    it('exports GOLD as RGB array', () => {
      expect(GOLD).toEqual([212, 175, 55]);
    });

    it('exports DARK as RGB array', () => {
      expect(DARK).toEqual([26, 26, 26]);
    });

    it('exports all 8 color constants', () => {
      [GOLD, DARK, GRAY, LIGHT_GRAY, GREEN, RED, WHITE, BG_LIGHT].forEach((color) => {
        expect(color).toHaveLength(3);
        color.forEach((val) => {
          expect(val).toBeGreaterThanOrEqual(0);
          expect(val).toBeLessThanOrEqual(255);
        });
      });
    });

    it('exports MARGIN as 20', () => {
      expect(MARGIN).toBe(20);
    });
  });

  describe('sha256HexSync', () => {
    it('matches standard FIPS 180-4 SHA-256 vector for "abc"', () => {
      expect(sha256HexSync('abc')).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      );
    });

    it('returns a deterministic 64-char lowercase hex digest', () => {
      const a = sha256HexSync('Mind Light Grant Report');
      const b = sha256HexSync('Mind Light Grant Report');
      expect(a).toBe(b);
      expect(a).toMatch(/^[0-9a-f]{64}$/);
    });
  });

  describe('fmt', () => {
    it('formats a number as USD currency', () => {
      expect(fmt(1234.56)).toContain('1,234.56');
      expect(fmt(1234.56)).toMatch(/^\$/);
    });

    it('handles zero, null, undefined, and NaN', () => {
      expect(fmt(0)).toBe('$0.00');
      expect(fmt(null)).toBe('$0.00');
      expect(fmt(undefined)).toBe('$0.00');
      expect(fmt(NaN)).toBe('$0.00');
    });

    it('handles negative and large numbers', () => {
      expect(fmt(-100)).toContain('100.00');
      expect(fmt(1000000)).toContain('1,000,000');
    });
  });

  describe('fmtDate', () => {
    it('formats a date string to long US format', () => {
      const result = fmtDate('2026-03-15');
      expect(result).toContain('March');
      expect(result).toContain('2026');
    });

    it('returns N/A for falsy input', () => {
      expect(fmtDate(null)).toBe('N/A');
      expect(fmtDate(undefined)).toBe('N/A');
      expect(fmtDate('')).toBe('N/A');
    });
  });

  describe('fmtDateShort', () => {
    it('formats a date to short US format', () => {
      const result = fmtDateShort('2026-03-15');
      expect(result).toContain('Mar');
      expect(result).toContain('2026');
    });

    it('returns N/A for falsy input', () => {
      expect(fmtDateShort(null)).toBe('N/A');
    });
  });

  describe('createDoc', () => {
    it('defaults to US Letter portrait dimensions (215.9 x 279.4 mm)', () => {
      const doc = createDoc();
      const w = doc.internal.pageSize.getWidth();
      const h = doc.internal.pageSize.getHeight();
      expect(w).toBeCloseTo(215.9, 0);
      expect(h).toBeCloseTo(279.4, 0);
      expect(h).toBeGreaterThan(w);
    });

    it('respects explicit a4 page size from reportStandards', () => {
      const doc = createDoc('p', 'a4');
      const w = doc.internal.pageSize.getWidth();
      const h = doc.internal.pageSize.getHeight();
      expect(w).toBeCloseTo(210, 0);
      expect(h).toBeCloseTo(297, 0);
    });

    it('creates landscape orientation when specified', () => {
      const doc = createDoc('l');
      const w = doc.internal.pageSize.getWidth();
      const h = doc.internal.pageSize.getHeight();
      expect(w).toBeGreaterThan(h);
    });
  });

  describe('addIssuerLetterhead', () => {
    it('renders org legal name, EIN, accent top rule, and DRAFT watermark by default', () => {
      const doc = createDoc();
      const textSpy = vi.spyOn(doc, 'text');
      const fillSpy = vi.spyOn(doc, 'setFillColor');
      const y = addIssuerLetterhead(doc, {
        source: {
          name: 'Riverbend Kitchen',
          ein: '94-1234567',
          mailing_address: '412 River Rd',
          city: 'Oakland',
          state: 'CA',
          postal_code: '94607',
          theme_color: '#1e40af',
          report_standards: { legalName: 'Riverbend Community Kitchen, Inc.' },
        },
        title: 'Grant Report',
        subtitle: 'FY2026 Q3',
      });
      expect(y).toBeGreaterThan(30);
      const written = textSpy.mock.calls.map((c) => String(c[0]));
      expect(written).toContain('Riverbend Community Kitchen, Inc.');
      expect(written.some((line) => line.includes('EIN 94-1234567'))).toBe(true);
      expect(written).toContain('DRAFT');
      expect(written).toContain('Grant Report');
      expect(fillSpy).toHaveBeenCalledWith(30, 64, 175);
    });

    it('suppresses DRAFT watermark when attested is true', () => {
      const doc = createDoc();
      const textSpy = vi.spyOn(doc, 'text');
      const letterhead = letterheadFrom({
        name: 'Clean Water Initiative',
        ein: '12-3456789',
      });
      addIssuerLetterhead(doc, {
        letterhead,
        title: 'Grant Report',
        attested: true,
      });
      const written = textSpy.mock.calls.map((c) => String(c[0]));
      expect(written).not.toContain('DRAFT');
      expect(written).toContain('Clean Water Initiative');
    });
  });

  describe('addVerificationSealFooter', () => {
    it('stamps a quiet 7pt Mind Light SHA-256 verification seal and page numbers', () => {
      const doc = createDoc();
      const textSpy = vi.spyOn(doc, 'text');
      const sizeSpy = vi.spyOn(doc, 'setFontSize');
      const letterhead = letterheadFrom({
        name: 'Clean Water Initiative',
        ein: '12-3456789',
      });
      const digest = addVerificationSealFooter(doc, {
        letterhead,
        hashPayload: 'test-packet-payload',
        generatedDate: '2026-12-07',
        attested: true,
      });

      expect(digest).toBe(sha256HexSync('test-packet-payload'));
      expect(sizeSpy).toHaveBeenCalledWith(7);
      const written = textSpy.mock.calls.map((c) => String(c[0]));
      expect(
        written.some(
          (line) =>
            line.includes('Verified by Mind Light') &&
            line.includes(`SHA-256 ${digest.slice(0, 16)}`),
        ),
      ).toBe(true);
      expect(written).toContain('Page 1 of 1');
    });
  });

  describe('addPageHeader', () => {
    it('returns a Y position after the header', () => {
      const doc = createDoc();
      const pw = doc.internal.pageSize.getWidth();
      const y = addPageHeader(doc, 'Test Title', 'Test Subtitle', pw);
      expect(y).toBeGreaterThan(20);
    });

    it('handles null subtitle', () => {
      const doc = createDoc();
      const pw = doc.internal.pageSize.getWidth();
      expect(() => addPageHeader(doc, 'Test Title', null, pw)).not.toThrow();
    });
  });

  describe('addLine', () => {
    it('draws a line on the document', () => {
      const doc = createDoc();
      expect(() => addLine(doc, 50)).not.toThrow();
    });

    it('accepts custom color', () => {
      const doc = createDoc();
      expect(() => addLine(doc, 50, GOLD)).not.toThrow();
    });
  });

  describe('checkPageBreak', () => {
    it('returns same Y if enough space on page', () => {
      const doc = createDoc();
      const result = checkPageBreak(doc, 100, 20);
      expect(result).toBe(100);
    });

    it('adds a page and resets Y when not enough space', () => {
      const doc = createDoc();
      const pageH = doc.internal.pageSize.getHeight();
      const result = checkPageBreak(doc, pageH - 10, 50);
      expect(result).toBeLessThan(pageH - 10);
    });
  });

  describe('writeBlock', () => {
    it('writes text and returns updated Y', () => {
      const doc = createDoc();
      const newY = writeBlock(doc, 'Hello World', 50);
      expect(newY).toBeGreaterThan(50);
    });

    it('handles long text that wraps', () => {
      const doc = createDoc();
      const longText = 'A'.repeat(500);
      const newY = writeBlock(doc, longText, 50);
      expect(newY).toBeGreaterThan(50);
    });
  });

  describe('sectionHeader', () => {
    it('returns updated Y after rendering section header', () => {
      const doc = createDoc();
      const y = sectionHeader(doc, 50, 'Test Section');
      expect(y).toBeGreaterThan(50);
    });
  });

  describe('tableHeader', () => {
    it('renders column headers and returns updated Y', () => {
      const doc = createDoc();
      const pw = doc.internal.pageSize.getWidth();
      const cols = [
        { label: 'Name', x: 20 },
        { label: 'Value', x: 100 },
      ];
      const y = tableHeader(doc, 50, cols, pw);
      expect(y).toBeGreaterThan(50);
    });
  });

  describe('addFooter', () => {
    it('adds footer to all pages without throwing', () => {
      const doc = createDoc();
      expect(() => addFooter(doc, 'Test Org')).not.toThrow();
    });

    it('works without org name', () => {
      const doc = createDoc();
      expect(() => addFooter(doc)).not.toThrow();
    });
  });
});
