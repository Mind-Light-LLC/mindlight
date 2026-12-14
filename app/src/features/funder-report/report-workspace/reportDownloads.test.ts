import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SavedReportRevision } from '@features/artifacts';
import { exportReportDOCX } from '@lib/export/reportDocumentDOCX';
import { exportReportPDF } from '@lib/export/reportDocumentPDF';
import { exportReportXLSX } from '@lib/export/reportDocumentXLSX';
import { letterheadFrom } from '@lib/export/reportStandards';
import { downloadSavedReport, previewSavedReport } from './reportDownloads';

vi.mock('@lib/export/reportDocumentPDF', () => ({ exportReportPDF: vi.fn() }));
vi.mock('@lib/export/reportDocumentDOCX', () => ({ exportReportDOCX: vi.fn() }));
vi.mock('@lib/export/reportDocumentXLSX', () => ({ exportReportXLSX: vi.fn() }));

const revision = (): SavedReportRevision => ({
  artifactId: 'report-1',
  nonprofitId: 'org-1',
  checkpointId: 'checkpoint-1',
  version: 1,
  savedAt: '2026-09-09T12:00:00Z',
  actorId: 'staff-1',
  doc: {} as SavedReportRevision['doc'],
});

describe('report downloads', () => {
  beforeEach(() => {
    vi.mocked(exportReportPDF).mockReset();
    vi.mocked(exportReportDOCX).mockReset();
    vi.mocked(exportReportXLSX).mockReset();
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:report'),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns the PDF bytes for a saved-report preview', async () => {
    const blob = new Blob(['pdf'], { type: 'application/pdf' });
    vi.mocked(exportReportPDF).mockResolvedValue({
      blob,
      filename: 'report.pdf',
      notices: [],
      revision: revision(),
    });

    await expect(previewSavedReport(revision())).resolves.toEqual({ blob });
    expect(exportReportPDF).toHaveBeenCalledWith(revision(), null);
  });

  it('hands the letterhead to the preview and to every download', async () => {
    const letterhead = letterheadFrom({ name: 'Riverbend Community Kitchen', ein: '00-0000000' });
    const blob = new Blob(['pdf'], { type: 'application/pdf' });
    vi.mocked(exportReportPDF).mockResolvedValue({
      blob,
      filename: 'report.pdf',
      notices: [],
      revision: revision(),
    });
    vi.mocked(exportReportDOCX).mockResolvedValue({
      blob,
      filename: 'report.docx',
      notices: [],
      revision: revision(),
    });
    vi.mocked(exportReportXLSX).mockResolvedValue({
      blob,
      filename: 'report.xlsx',
      notices: [],
      revision: revision(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    await previewSavedReport(revision(), letterhead);
    expect(exportReportPDF).toHaveBeenLastCalledWith(revision(), letterhead);
    await downloadSavedReport(revision(), 'pdf', letterhead);
    expect(exportReportPDF).toHaveBeenLastCalledWith(revision(), letterhead);
    await downloadSavedReport(revision(), 'docx', letterhead);
    expect(exportReportDOCX).toHaveBeenLastCalledWith(revision(), letterhead);
    await downloadSavedReport(revision(), 'xlsx', letterhead);
    expect(exportReportXLSX).toHaveBeenLastCalledWith(revision(), letterhead);
  });

  it.each([
    ['pdf', exportReportPDF, 'report.pdf'],
    ['docx', exportReportDOCX, 'report.docx'],
    ['xlsx', exportReportXLSX, 'report.xlsx'],
  ] as const)('downloads the saved %s export', async (format, exporter, filename) => {
    const blob = new Blob(['document'], { type: 'application/octet-stream' });
    vi.mocked(exporter).mockResolvedValue({ blob, filename, notices: [], revision: revision() });
    const append = vi.spyOn(document.body, 'appendChild');
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    vi.useFakeTimers();

    await downloadSavedReport(revision(), format);
    const appended = append.mock.calls[0]?.[0] as HTMLAnchorElement;
    expect(exporter).toHaveBeenCalledWith(revision(), null);
    expect(appended.download).toBe(filename);
    expect(click).toHaveBeenCalledOnce();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:report');
  });
});
