// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PACKET_NOT_RECORDED } from '@lib/export/packetPdfBuilder';
import { downloadExportBlob, PacketPreviewSections } from './PreviewSheetSections';

describe('PreviewSheetSections', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders row-based, narrative body, empty-note, and bare sections', () => {
    render(
      <PacketPreviewSections
        headingStyle={{ fontWeight: 700 }}
        sections={[
          {
            id: 'funding',
            heading: 'Funding Summary',
            rows: [
              { label: 'Awarded', value: '$100,000' },
              { label: 'Spent', value: null, note: 'Awaiting Q4 close.' },
            ],
          },
          {
            id: 'activities',
            heading: 'Program Activities',
            body: 'Distributed 2,400 produce boxes across East Oakland.',
          },
          {
            id: 'outcomes',
            heading: 'Outcomes',
            emptyNote: 'No outcomes recorded yet.',
          },
          {
            id: 'appendix',
            heading: 'Appendix',
          },
        ]}
      />,
    );

    expect(screen.getByText('Funding Summary')).toBeTruthy();
    expect(screen.getByText('Awarded')).toBeTruthy();
    expect(screen.getByText('$100,000')).toBeTruthy();
    expect(screen.getByText(PACKET_NOT_RECORDED)).toBeTruthy();
    expect(screen.getByText('Awaiting Q4 close.')).toBeTruthy();
    expect(screen.getByText('Distributed 2,400 produce boxes across East Oakland.')).toBeTruthy();
    expect(screen.getByText('No outcomes recorded yet.')).toBeTruthy();
    expect(screen.getByText('Appendix')).toBeTruthy();
  });

  it('creates an object URL, clicks a temporary download anchor, and revokes the URL', () => {
    const createSpy = vi.fn(() => 'blob:https://mindlight.studio/test-docx');
    const revokeSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createSpy,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeSpy,
    });

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const appendSpy = vi.spyOn(document.body, 'appendChild');
    const removeSpy = vi.spyOn(document.body, 'removeChild');

    const blob = new Blob(['test'], { type: 'application/octet-stream' });
    downloadExportBlob(blob, 'Riverbend_Report.docx');

    expect(createSpy).toHaveBeenCalledWith(blob);
    expect(appendSpy).toHaveBeenCalledTimes(1);
    const anchor = appendSpy.mock.calls[0]?.[0] as HTMLAnchorElement;
    expect(anchor.download).toBe('Riverbend_Report.docx');
    expect(anchor.href).toBe('blob:https://mindlight.studio/test-docx');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(removeSpy).toHaveBeenCalledWith(anchor);
    expect(revokeSpy).toHaveBeenCalledWith('blob:https://mindlight.studio/test-docx');
  });

  it('no-ops safely when URL.createObjectURL is unavailable', () => {
    const originalCreate = URL.createObjectURL;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    try {
      const blob = new Blob(['test']);
      expect(() => downloadExportBlob(blob, 'Noop.docx')).not.toThrow();
    } finally {
      Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        writable: true,
        value: originalCreate,
      });
    }
  });
});
