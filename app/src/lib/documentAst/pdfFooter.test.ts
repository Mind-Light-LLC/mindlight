import { jsPDF } from 'jspdf';
import { describe, expect, it, vi } from 'vitest';
import { letterheadFrom } from '@lib/export/reportStandards';
import { parseHexColorToRgb, stampZeroFingerprintPdfFooter } from './pdfFooter';

describe('pdfFooter', () => {
  describe('parseHexColorToRgb', () => {
    it('parses 6-digit and 3-digit hex colors and returns null for absent or invalid strings', () => {
      expect(parseHexColorToRgb('#1a2b3c')).toEqual([26, 43, 60]);
      expect(parseHexColorToRgb('  #f0a  ')).toEqual([255, 0, 170]);
      expect(parseHexColorToRgb(null)).toBeNull();
      expect(parseHexColorToRgb(undefined)).toBeNull();
      expect(parseHexColorToRgb('')).toBeNull();
      expect(parseHexColorToRgb('rgb(10, 20, 30)')).toBeNull();
      expect(parseHexColorToRgb('#12345')).toBeNull();
    });
  });

  describe('stampZeroFingerprintPdfFooter', () => {
    it('stamps organization footer lines and page numbers across every page with zero platform branding', () => {
      const doc = new jsPDF({ unit: 'mm', format: 'letter' });
      doc.text('Page one body', 20, 30);
      doc.addPage();
      doc.text('Page two body', 20, 30);

      const textSpy = vi.spyOn(doc, 'text');
      const drawRule = vi.fn();
      const letterhead = letterheadFrom({
        name: 'Narika',
        ein: '94-3178820',
        website_url: 'https://narika.org',
      });

      stampZeroFingerprintPdfFooter(doc, letterhead, drawRule);

      expect(drawRule).toHaveBeenCalledTimes(2);
      const stampedTexts = textSpy.mock.calls.map((call) => String(call[0]));
      expect(stampedTexts.some((t) => t.includes('Narika'))).toBe(true);
      expect(stampedTexts).toContain('Page 1 of 2');
      expect(stampedTexts).toContain('Page 2 of 2');
      expect(stampedTexts.some((t) => /mind light|sha-?256/i.test(t))).toBe(false);
    });

    it('falls back to displayName and omits page numbers when footer.pageNumbers is false', () => {
      const doc = new jsPDF({ unit: 'mm', format: 'letter' });
      const textSpy = vi.spyOn(doc, 'text');
      const drawRule = vi.fn();
      const base = letterheadFrom({ name: 'Oak Street Community Services' });
      const letterhead = {
        ...base,
        footerLines: [],
        standards: {
          ...base.standards,
          footer: { ...base.standards.footer, pageNumbers: false },
        },
      };

      stampZeroFingerprintPdfFooter(doc, letterhead, drawRule);

      expect(drawRule).toHaveBeenCalledTimes(1);
      const stampedTexts = textSpy.mock.calls.map((call) => String(call[0]));
      expect(stampedTexts).toEqual(['Oak Street Community Services']);
    });
  });
});
