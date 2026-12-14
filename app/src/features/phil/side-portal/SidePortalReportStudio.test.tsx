import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidePortalDocStyleBar } from './SidePortalDocStyleBar';
import { SidePortalLauncherView } from './SidePortalLauncherView';
import { SidePortalWaveEditBar } from './SidePortalWaveEditBar';
import { buildBrandedExportHtml } from './sidePortalDocExport';
import {
  DEFAULT_SIDE_PORTAL_DOC_STYLE,
  SIDE_PORTAL_FONT_OPTIONS,
  extractStyleFromUploadedReport,
} from './sidePortalDocStyle';

describe('SidePortal Reports & Live Document Studio', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('filters editable documents by Outreach, Finance, Campaigns, and Operations (including Program Sheet and Sign-In Sheet)', () => {
    render(
      <SidePortalLauncherView
        artifacts={[]}
        onNavigateUrl={vi.fn()}
        onOpenRunLog={vi.fn()}
        onOpenFiles={vi.fn()}
        onCreateOutboundDoc={vi.fn()}
        onSelectArtifact={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByTestId('side-portal-cat-outreach'));
    expect(screen.getByTestId('side-portal-doc-donor_email')).toBeInTheDocument();
    expect(screen.getByTestId('side-portal-doc-mass_email')).toBeInTheDocument();
    expect(screen.queryByTestId('side-portal-doc-report')).toBeNull();

    fireEvent.click(screen.getByTestId('side-portal-cat-operations'));
    expect(screen.getByTestId('side-portal-doc-program_sheet')).toBeInTheDocument();
    expect(screen.getByTestId('side-portal-doc-sign_in_sheet')).toBeInTheDocument();
    expect(screen.queryByTestId('side-portal-doc-donor_email')).toBeNull();

    fireEvent.click(screen.getByTestId('side-portal-cat-campaigns'));
    expect(screen.getByTestId('side-portal-doc-campaign_roi')).toBeInTheDocument();
    expect(screen.queryByTestId('side-portal-doc-program_sheet')).toBeNull();

    fireEvent.click(screen.getByTestId('side-portal-cat-finance'));
    expect(screen.getByTestId('side-portal-doc-report')).toBeInTheDocument();
  });

  it('renders a single-line style bar with Re-draft only (no Warmer/Shorter/Add impact line), font picker, and Match report', () => {
    const onRedraft = vi.fn();
    const onChangeFont = vi.fn();
    const onChangeColor = vi.fn();

    render(
      <SidePortalDocStyleBar
        style={DEFAULT_SIDE_PORTAL_DOC_STYLE}
        isStreaming={false}
        onRedraft={onRedraft}
        onChangeColor={onChangeColor}
        onChangeFont={onChangeFont}
        onUploadImage={vi.fn()}
        onMatchReportFile={vi.fn()}
      />,
    );

    expect(screen.getByTestId('side-portal-redraft-btn')).toHaveTextContent('Re-draft');
    expect(screen.queryByText('Warmer')).toBeNull();
    expect(screen.queryByText('Shorter')).toBeNull();
    expect(screen.queryByText('Add impact line')).toBeNull();

    fireEvent.click(screen.getByTestId('side-portal-redraft-btn'));
    expect(onRedraft).toHaveBeenCalledTimes(1);

    const fontTrigger = screen.getByTestId('side-portal-font-select').querySelector('button');
    expect(fontTrigger).not.toBeNull();
    fireEvent.click(fontTrigger!);
    fireEvent.click(screen.getByRole('option', { name: /Aa Manrope/i }));
    expect(onChangeFont).toHaveBeenCalledWith(SIDE_PORTAL_FONT_OPTIONS[5].value);
  });

  it('renders the glowing wave edit bar with voice mic and submits live edit instructions', () => {
    const onApply = vi.fn();
    render(<SidePortalWaveEditBar isStreaming={false} onApplyInstruction={onApply} />);

    expect(screen.getByTestId('side-portal-wave-mic')).toBeInTheDocument();
    const input = screen.getByTestId('side-portal-wave-input');
    fireEvent.change(input, { target: { value: 'Tighten the budget summary' } });
    fireEvent.click(screen.getByTestId('side-portal-wave-apply'));

    expect(onApply).toHaveBeenCalledWith('Tighten the budget summary');
  });

  it('extracts brand colors and font cues from an uploaded past report and builds branded export HTML', async () => {
    const file = new File(
      [
        '<html><style>body{font-family:Merriweather;color:#123456;background:#abcdef;}</style></html>',
      ],
      '2025-Annual-Report.pdf',
      { type: 'application/pdf' },
    );
    const matched = await extractStyleFromUploadedReport(file, DEFAULT_SIDE_PORTAL_DOC_STYLE);
    expect(matched.matchedSourceName).toBe('2025-Annual-Report.pdf');
    expect(matched.primaryColor).toBe('#123456');
    expect(matched.fontFamily).toContain('Merriweather');

    const html = buildBrandedExportHtml({
      orgName: 'San Lorenzo Family Help Center',
      title: 'Program Sheet',
      body: 'Households served: 412\n\n- Expanded Thursday pickup',
      style: matched,
      images: [{ id: '1', src: 'data:image/png;base64,AAA', alt: 'Pantry team' }],
      citations: ['Program Ledger'],
    });
    expect(html).toContain('San Lorenzo Family Help Center');
    expect(html).toContain('#123456');
    expect(html).toContain('Merriweather');
    expect(html).toContain('Pantry team');
  });
});
