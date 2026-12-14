import { afterEach, describe, expect, it, vi } from 'vitest';
import { documentExportApi } from '@api';
import { buildGrantApplicationCanonicalDocument } from '@lib/export/canonicalDocx';
import * as canonicalDocx from '@lib/export/canonicalDocx';
import {
  exportButtonStyle,
  exportEyebrowStyle,
  exportHeaderRowStyle,
  exportPanelStyle,
  exportRowStyle,
  exportSecondaryButtonStyle,
  invokeAndDownloadTypesetPacket,
} from './exportPanelStyles';

describe('exportPanelStyles & invokeAndDownloadTypesetPacket', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exports Grant workspace style tokens and invokes typesetter packet download cleanly', async () => {
    expect(exportButtonStyle.cursor).toBe('pointer');
    expect(exportSecondaryButtonStyle.cursor).toBe('pointer');
    expect(exportPanelStyle.borderRadius).toBe(18);
    expect(exportRowStyle.fontSize).toBe(13);
    expect(exportHeaderRowStyle.display).toBe('flex');
    expect(exportEyebrowStyle.textTransform).toBe('uppercase');

    const built = buildGrantApplicationCanonicalDocument({
      title: 'Ford Foundation Proposal',
      organizationName: 'San Lorenzo Family Help Center',
      zeroFingerprint: true,
    });

    const missingOrg = await invokeAndDownloadTypesetPacket({
      nonprofitId: null,
      safeName: 'ford-foundation',
      document: built.document,
      pageSize: 'letter',
      documentChecklist: null,
    });
    expect(missingOrg.receipt).toBeNull();
    expect(missingOrg.errorMessage).toContain('Select an active nonprofit workspace');

    const dlSpy = vi.spyOn(canonicalDocx, 'downloadExportBlob').mockImplementation(() => {});
    vi.spyOn(documentExportApi, 'exportTypesetPdfDocument').mockResolvedValueOnce({
      data: {
        pdfBase64: btoa('%PDF-1.7\n%%EOF\n'),
        pdfBlob: new Blob(['%PDF-1.7\n%%EOF\n'], { type: 'application/pdf' }),
        pageCount: 2,
        primaryPageCount: 2,
        attachmentPageCount: 0,
        contentSha256: 'c'.repeat(64),
        warnings: [],
      },
      error: null,
    });

    const ok = await invokeAndDownloadTypesetPacket({
      nonprofitId: 'org-1',
      safeName: 'ford-foundation',
      document: built.document,
      pageSize: 'letter',
      documentChecklist: [],
    });
    expect(ok.errorMessage).toBeNull();
    expect(ok.receipt).toEqual({ pageCount: 2, sha256: 'c'.repeat(64) });
    expect(dlSpy).toHaveBeenCalledTimes(1);

    vi.spyOn(documentExportApi, 'exportTypesetPdfDocument').mockResolvedValueOnce({
      data: null,
      error: new Error('Typesetter unavailable'),
    });
    const failed = await invokeAndDownloadTypesetPacket({
      nonprofitId: 'org-1',
      safeName: 'ford-foundation',
      document: built.document,
      pageSize: 'letter',
      documentChecklist: [],
    });
    expect(failed.receipt).toBeNull();
    expect(failed.errorMessage).toBe('Typesetter unavailable');
  });
});
