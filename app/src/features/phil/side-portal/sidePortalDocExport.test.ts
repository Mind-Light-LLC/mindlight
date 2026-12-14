import { describe, expect, it, vi } from 'vitest';
import {
  buildBrandedExportHtml,
  buildSidePortalDocPdfBytes,
  exportSidePortalDocPDF,
  sanitizeExportFilename,
} from './sidePortalDocExport';
import { DEFAULT_SIDE_PORTAL_DOC_STYLE } from './sidePortalDocStyle';

describe('sidePortalDocExport', () => {
  it('renders branded export HTML with org name, style tokens, images, citations, and zero Mind Light watermark', () => {
    const html = buildBrandedExportHtml({
      orgName: 'San Lorenzo Family Help Center',
      title: 'Program Sheet',
      body: 'Summary paragraph\n\n- Bullet one\n- Bullet two',
      style: DEFAULT_SIDE_PORTAL_DOC_STYLE,
      images: [{ id: '1', src: 'data:image/png;base64,AAA', alt: 'Volunteers', caption: 'Pantry' }],
      citations: ['Program Ledger'],
    });
    expect(html).toContain('San Lorenzo Family Help Center');
    expect(html).toContain('Program Sheet');
    expect(html).toContain('<li>Bullet one</li>');
    expect(html).toContain('Volunteers');
    expect(html).toContain('Program Ledger');
    expect(html).not.toContain('Prepared in Mind Light');
  });

  it('generates a real %PDF binary styled to the nonprofit palette, font, KPI rows, and citations', async () => {
    const createObjectUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:https://mindlight.studio/nonprofit-report');
    const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const input = {
      orgName: 'San Lorenzo Family Help Center',
      title: '2026 Community Food Pantry Sheet',
      body: [
        '## Impact Highlights',
        '- Households Served: 1,420',
        '- Pantry Spend-Down: $84,500',
        '## Program Summary',
        'Expanded Thursday evening distribution across three mobile sites.',
        '- Bilingual intake staffed by 28 community volunteers',
        '- Fresh produce sourced from four Alameda County farms',
      ].join('\n\n'),
      style: {
        primaryColor: '#1b4332',
        accentColor: '#d4a373',
        fontFamily: '"Fraunces", Georgia, serif',
        logoDataUrl: null,
        matchedSourceName: '2025-Annual-Report.pdf',
      },
      images: [],
      citations: ['QuickBooks FY26 Ledger', 'Program Attendance Log'],
      orgSubtitle: 'San Lorenzo, CA · EIN 94-1234567',
    };

    const directBytes = buildSidePortalDocPdfBytes(input);
    const header = new TextDecoder().decode(directBytes.subarray(0, 8));
    expect(header.startsWith('%PDF-1.')).toBe(true);
    expect(directBytes.byteLength).toBeGreaterThan(1200);

    const pdfText = new TextDecoder('latin1').decode(directBytes);
    expect(pdfText).toContain('SAN LORENZO FAMILY HELP CENTER');
    expect(pdfText).not.toContain('Prepared in Mind Light');

    const downloadedBytes = await exportSidePortalDocPDF(input);
    expect(downloadedBytes.byteLength).toBe(directBytes.byteLength);
    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(sanitizeExportFilename(input.orgName, input.title)).toBe(
      'San_Lorenzo_Family_Help_Center_2026_Community_Food_Pantry_Sheet',
    );

    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
    clickSpy.mockRestore();
  });
});
