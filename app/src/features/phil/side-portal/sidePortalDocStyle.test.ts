import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SIDE_PORTAL_DOC_STYLE,
  extractStyleFromUploadedReport,
  loadOrgDocStyle,
  resolveNonprofitDocStyle,
  saveOrgDocStyle,
} from './sidePortalDocStyle';

describe('sidePortalDocStyle', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('persists and reloads org document style by nonprofit id', () => {
    const next = {
      ...DEFAULT_SIDE_PORTAL_DOC_STYLE,
      primaryColor: '#0f766e',
      matchedSourceName: 'Annual.pdf',
    };
    saveOrgDocStyle('np-test', next);
    expect(loadOrgDocStyle('np-test')).toEqual(next);
  });

  it('hydrates default report styling directly from the nonprofit brand record', () => {
    const style = resolveNonprofitDocStyle({
      id: 'np-san-lorenzo',
      name: 'San Lorenzo Family Help Center',
      theme_color: 'sage',
      logo_url: 'https://cdn.mindlight.studio/logos/san-lorenzo.png',
      appearance: {
        accentHex: '#2A6F97',
        fontPairing: 'manrope',
      },
    });
    expect(style.accentColor).toBe('#2a6f97');
    expect(style.primaryColor).not.toBe('#ffffff');
    expect(style.fontFamily).toContain('Fraunces');
    expect(style.logoDataUrl).toBe('https://cdn.mindlight.studio/logos/san-lorenzo.png');
    expect(
      loadOrgDocStyle('np-san-lorenzo', {
        id: 'np-san-lorenzo',
        theme_color: 'coral',
        logo_url: 'https://cdn.mindlight.studio/logos/coral.png',
      }).accentColor,
    ).toBe('#e07a5f');
  });

  it('extracts palette and font hints from HTML, DOCX XML, and PDF RGB operators', async () => {
    const htmlFile = new File(
      ['<style>body{font-family:Lora;color:#224466;border-color:#aa5511;}</style>'],
      '2025-Report.html',
      { type: 'text/html' },
    );
    const htmlMatched = await extractStyleFromUploadedReport(
      htmlFile,
      DEFAULT_SIDE_PORTAL_DOC_STYLE,
    );
    expect(htmlMatched.primaryColor).toBe('#224466');
    expect(htmlMatched.accentColor).toBe('#aa5511');
    expect(htmlMatched.fontFamily).toContain('Lora');
    expect(htmlMatched.matchedSourceName).toBe('2025-Report.html');

    const docxXmlFile = new File(
      [
        '<a:clrScheme><a:dk1><a:srgbClr val="1B4332"/></a:dk1><a:accent1><a:srgbClr val="D4A373"/></a:accent1></a:clrScheme><w:rFonts w:ascii="Merriweather"/>',
      ],
      'Board-Packet.docx',
      { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
    );
    const docxMatched = await extractStyleFromUploadedReport(
      docxXmlFile,
      DEFAULT_SIDE_PORTAL_DOC_STYLE,
    );
    expect(docxMatched.primaryColor).toBe('#1b4332');
    expect(docxMatched.accentColor).toBe('#d4a373');
    expect(docxMatched.fontFamily).toContain('Merriweather');

    const pdfStreamFile = new File(
      ['%PDF-1.7\n/BaseFont /Fraunces-Bold\n0.12 0.23 0.37 rg\n0.78 0.54 0.17 RG\n'],
      'Past-Annual-Report.pdf',
      { type: 'application/pdf' },
    );
    const pdfMatched = await extractStyleFromUploadedReport(
      pdfStreamFile,
      DEFAULT_SIDE_PORTAL_DOC_STYLE,
    );
    expect(pdfMatched.primaryColor).toBe('#1f3b5e');
    expect(pdfMatched.accentColor).toBe('#c78a2b');
    expect(pdfMatched.fontFamily).toContain('Fraunces');
  });
});
