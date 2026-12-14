import { inflateRawSync } from 'node:zlib';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildFunderReport } from '@lib/export/funderReport/model';

const mocks = vi.hoisted(() => ({
  listForGrant: vi.fn(),
  listPrograms: vi.fn(),
  listTransactions: vi.fn(),
  listForPrograms: vi.fn(),
  downloadFunderReport: vi.fn(),
  toastSuccess: vi.fn(),
  toastPartial: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@api', () => ({
  grantAllocationsApi: { listForGrant: mocks.listForGrant },
  programsApi: { list: mocks.listPrograms },
  financialsApi: { listTransactions: mocks.listTransactions },
  programOutcomesApi: { listForPrograms: mocks.listForPrograms },
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({
    success: mocks.toastSuccess,
    partial: mocks.toastPartial,
    error: mocks.toastError,
  }),
}));

vi.mock('@lib/export/funderReportPDF', () => ({
  downloadFunderReport: mocks.downloadFunderReport,
}));

import GrantReportExportButton from './GrantReportExportButton';

async function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'));
    reader.readAsArrayBuffer(blob);
  });
}

async function readBlobXml(blob: Blob, targetName: string): Promise<string> {
  const arrayBuffer = await blobToArrayBuffer(blob);
  const buf = Buffer.from(arrayBuffer);
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  const count = buf.readUInt16LE(eocd + 10);
  let cd = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i += 1) {
    const method = buf.readUInt16LE(cd + 10);
    const compSize = buf.readUInt32LE(cd + 20);
    const nameLen = buf.readUInt16LE(cd + 28);
    const extraLen = buf.readUInt16LE(cd + 30);
    const commentLen = buf.readUInt16LE(cd + 32);
    const localOffset = buf.readUInt32LE(cd + 42);
    const name = buf.subarray(cd + 46, cd + 46 + nameLen).toString('utf8');
    if (name === targetName) {
      const localNameLen = buf.readUInt16LE(localOffset + 26);
      const localExtraLen = buf.readUInt16LE(localOffset + 28);
      const start = localOffset + 30 + localNameLen + localExtraLen;
      const slice = buf.subarray(start, start + compSize);
      return (method === 8 ? inflateRawSync(slice) : slice).toString('utf8');
    }
    cd += 46 + nameLen + extraLen + commentLen;
  }
  return '';
}

describe('GrantReportExportButton', () => {
  let anchorClickSpy: ReturnType<typeof vi.spyOn>;

  beforeAll(() => {
    anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterAll(() => {
    anchorClickSpy.mockRestore();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listForGrant.mockResolvedValue({
      data: [
        {
          id: 'alloc-1',
          nonprofit_id: 'org-1',
          grant_id: 'grant-1',
          program_id: 'prog-1',
          allocated_amount: 20000,
          status: 'approved',
          time_window_start: '2026-01-01',
          time_window_end: '2026-12-31',
        },
      ],
      error: null,
    });
    mocks.listPrograms.mockResolvedValue({
      data: { programs: [{ id: 'prog-1', name: 'Youth Pantry' }] },
      error: null,
    });
    mocks.listTransactions.mockResolvedValue({
      data: [
        {
          id: 'tx-1',
          nonprofit_id: 'org-1',
          grant_id: 'grant-1',
          allocation_id: 'alloc-1',
          program_id: 'prog-1',
          transaction_date: '2026-05-10',
          amount: -4500,
          transaction_type: 'expense',
        },
      ],
      error: null,
      hasMore: false,
    });
    mocks.listForPrograms.mockResolvedValue({ data: [], error: null });
    mocks.downloadFunderReport.mockResolvedValue(undefined);
  });

  it('passes complete read flags and negative expense amounts so exported reports show real Committed, Spent, and Remaining', async () => {
    render(
      <GrantReportExportButton
        nonprofitId="org-1"
        grantId="grant-1"
        organizationName="Harbor Aid"
        grant={{
          id: 'grant-1',
          nonprofit_id: 'org-1',
          funder_name: 'Sierra Foundation',
          grant_name: 'Youth Resilience Grant',
          amount_awarded: 50000,
          project_period_start: '2026-01-01',
          project_period_end: '2026-12-31',
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Grant report (PDF)' }));

    await waitFor(() => expect(mocks.downloadFunderReport).toHaveBeenCalledTimes(1));
    const reportArg = mocks.downloadFunderReport.mock.calls[0][0];
    expect(reportArg.allocationReadStatus).toBe('complete');
    expect(reportArg.spendReadStatus).toBe('complete');
    const model = buildFunderReport(reportArg);
    expect(model.figures.find((f) => f.key === 'awarded')?.value).toBe(50000);
    expect(model.figures.find((f) => f.key === 'allocated')?.value).toBe(20000);
    expect(model.figures.find((f) => f.key === 'spent')?.value).toBe(4500);
    expect(model.figures.find((f) => f.key === 'remaining')?.value).toBe(45500);
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Grant report downloaded.');
  });

  it('marks truncated or failed transaction reads as partial/failed and notifies via toast.partial', async () => {
    mocks.listTransactions.mockResolvedValueOnce({
      data: [],
      error: null,
      hasMore: true,
    });

    render(
      <GrantReportExportButton
        nonprofitId="org-1"
        grantId="grant-1"
        organizationName="Harbor Aid"
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Grant report (PDF)' }));

    await waitFor(() => expect(mocks.downloadFunderReport).toHaveBeenCalledTimes(1));
    const reportArg = mocks.downloadFunderReport.mock.calls[0][0];
    expect(reportArg.spendReadStatus).toBe('partial');
    expect(mocks.toastPartial).toHaveBeenCalledWith(
      'Grant report downloaded.',
      'Some figures could not be read and print as Not recorded.',
    );
  });

  it('builds and downloads a zero-fingerprint editable Word (.docx) twin with CPA accounting figures', async () => {
    let capturedBlob: Blob | null = null;
    const createUrlSpy = vi.fn((obj: Blob) => {
      capturedBlob = obj;
      return 'blob:grant-report-docx';
    });
    Object.defineProperty(URL, 'createObjectURL', { value: createUrlSpy, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });

    render(
      <GrantReportExportButton
        nonprofitId="org-1"
        grantId="grant-1"
        organizationName="Harbor Aid"
        grant={{
          id: 'grant-1',
          nonprofit_id: 'org-1',
          funder_name: 'Sierra Foundation',
          grant_name: 'Youth Resilience Grant',
          amount_awarded: 50000,
          project_period_start: '2026-01-01',
          project_period_end: '2026-12-31',
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Grant report (.docx)' }));

    await waitFor(() => expect(createUrlSpy).toHaveBeenCalledTimes(1));
    expect(anchorClickSpy).toHaveBeenCalledTimes(1);
    expect(capturedBlob).not.toBeNull();

    const coreXml = await readBlobXml(capturedBlob!, 'docProps/core.xml');
    const docXml = await readBlobXml(capturedBlob!, 'word/document.xml');
    expect(coreXml).toContain('<dc:creator>Harbor Aid</dc:creator>');
    expect(coreXml).not.toMatch(/mind\s*light/i);
    expect(docXml).not.toMatch(/mind\s*light/i);
    expect(docXml).toContain('>$50,000</w:t>');
    expect(docXml).toContain('>20,000</w:t>');
    expect(docXml).toContain('>4,500</w:t>');
    expect(docXml).toContain('>$45,500</w:t>');
    expect(docXml).toMatch(/<w:bottom[^>]*w:val="double"/);
    expect(mocks.toastSuccess).toHaveBeenCalledWith('Grant report downloaded.');
  });
});
