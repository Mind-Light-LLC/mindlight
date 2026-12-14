// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import {
  PacketPreviewSheet,
  buildPacketPdf,
  computePacketVerificationHash,
} from './PacketPreviewSheet';
import { DOCUMENT_PAPER, letterheadFrom } from './reportStandards';

const SAMPLE_SOURCE = {
  name: 'Riverbend Kitchen',
  ein: '94-1234567',
  mailing_address: '412 River Rd',
  city: 'Oakland',
  state: 'CA',
  postal_code: '94607',
  theme_color: '#1e40af',
  report_standards: {
    legalName: 'Riverbend Community Kitchen, Inc.',
    pageSize: 'letter',
  },
};

const SAMPLE_SECTIONS = [
  {
    id: 'funding',
    heading: 'Funding',
    rows: [
      { label: 'Amount awarded', value: '$250,000' },
      { label: 'Spent in reporting period', value: null, note: 'Pending reconciliation.' },
    ],
  },
  {
    id: 'activities',
    heading: 'Activities',
    body: 'Completed two rural water filtration installations.',
  },
];

describe('PacketPreviewSheet', () => {
  it('renders an 8.5 x 11 US Letter white-paper sheet with issuer letterhead and DRAFT watermark', () => {
    render(
      <PacketPreviewSheet
        title="Grant Report"
        subtitle="Rural Water Access Program"
        letterheadSource={SAMPLE_SOURCE}
        blockedLabels={['Spent in reporting period']}
        sections={SAMPLE_SECTIONS}
      />,
    );

    const sheet = screen.getByTestId('packet-preview-sheet');
    expect(sheet.getAttribute('data-page-size')).toBe('letter');
    expect(sheet.style.aspectRatio).toBe('8.5 / 11');
    expect(sheet.style.backgroundColor).toBe('rgb(255, 255, 255)');
    expect(DOCUMENT_PAPER.ground).toBe('#ffffff');

    expect(screen.getByText('Riverbend Community Kitchen, Inc.')).toBeTruthy();
    expect(screen.getByTestId('packet-issuer-identity').textContent).toContain('EIN 94-1234567');
    expect(screen.getByTestId('packet-draft-watermark').textContent).toBe('DRAFT');
    expect(screen.getByTestId('packet-gap-callout').textContent).toContain(
      'Not recorded: Spent in reporting period',
    );
    expect(screen.getByText('Not recorded')).toBeTruthy();
  });

  it('suppresses DRAFT watermark when attested is true', () => {
    render(
      <PacketPreviewSheet
        title="Grant Report"
        letterheadSource={SAMPLE_SOURCE}
        sections={SAMPLE_SECTIONS}
        attested
      />,
    );

    expect(screen.queryByTestId('packet-draft-watermark')).toBeNull();
    expect(screen.getByText('Attested final')).toBeTruthy();
  });

  it('builds a real US-Letter jsPDF binary and downloads it with matching SHA-256 seal on click', () => {
    const letterhead = letterheadFrom(SAMPLE_SOURCE);
    const expectedHash = computePacketVerificationHash(
      letterhead,
      'Grant Report',
      'FY2026',
      [],
      [],
      SAMPLE_SECTIONS,
    );

    const realDoc = buildPacketPdf({
      letterhead,
      title: 'Grant Report',
      subtitle: 'FY2026',
      sections: SAMPLE_SECTIONS,
      sha256: expectedHash,
    });
    expect(realDoc.internal.pageSize.getWidth()).toBeCloseTo(215.9, 0);
    expect(realDoc.internal.pageSize.getHeight()).toBeCloseTo(279.4, 0);
    expect(realDoc.output('datauristring')).toContain('application/pdf');

    const saveSpy = vi.spyOn(realDoc, 'save').mockImplementation(() => realDoc);
    const onDownloaded = vi.fn();

    render(
      <PacketPreviewSheet
        title="Grant Report"
        subtitle="FY2026"
        letterheadSource={SAMPLE_SOURCE}
        sections={SAMPLE_SECTIONS}
        filename="Riverbend_Grant_Report.pdf"
        buildPdf={(hash) => {
          expect(hash).toBe(expectedHash);
          return realDoc;
        }}
        onDownloaded={onDownloaded}
      />,
    );

    expect(screen.getByTestId('packet-verification-footer').textContent).toContain(
      `Verified by Mind Light · SHA-256 ${expectedHash.slice(0, 16)}`,
    );

    fireEvent.click(screen.getByText('Download PDF'));

    expect(saveSpy).toHaveBeenCalledWith('Riverbend_Grant_Report.pdf');
    expect(onDownloaded).toHaveBeenCalledWith({
      filename: 'Riverbend_Grant_Report.pdf',
      sha256: expectedHash,
    });
  });

  it('moves blockedLabels outside the white paper sheet and strips Mind Light and SHA-256 marks when zeroFingerprint is true', async () => {
    const onDownloadDocx = vi.fn().mockResolvedValue(undefined);

    render(
      <PacketPreviewSheet
        title="Grant Report"
        subtitle="Rural Water Access Program"
        letterheadSource={SAMPLE_SOURCE}
        blockedLabels={['Spent in reporting period']}
        sections={SAMPLE_SECTIONS}
        zeroFingerprint
        attested
        onDownloadDocx={onDownloadDocx}
      />,
    );

    const banner = screen.getByTestId('workspace-readiness-banner');
    const sheet = screen.getByTestId('packet-preview-sheet');

    expect(banner.textContent).toContain('Not recorded: Spent in reporting period');
    expect(sheet.contains(banner)).toBe(false);
    expect(screen.queryByTestId('packet-gap-callout')).toBeNull();
    expect(sheet.textContent).not.toMatch(/mind\s*light/i);
    expect(sheet.textContent).not.toContain('SHA-256');
    expect(sheet.textContent).toContain('Not recorded');

    fireEvent.click(screen.getByRole('button', { name: 'Download Word (.docx)' }));
    await waitFor(() => expect(onDownloadDocx).toHaveBeenCalledTimes(1));
  });
});
