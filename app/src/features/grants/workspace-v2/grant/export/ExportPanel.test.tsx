import { inflateRawSync } from 'node:zlib';
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { ApprovalEvent } from '@api';
import { pickCalendarDate } from '@components/ui/pickCalendarDate';

/**
 * The ExportPanel offers spreadsheet / DOCX / PDF / submission-package export
 * wired to the pipeline, renders the required-docs checklist, and triggers a
 * download (anchor click) on export. We stub URL.createObjectURL and the anchor
 * click so the export click is observable without a real file system.
 *
 * WHY THE ANCHOR STUB IS beforeAll AND NOT beforeEach. Export is ASYNC: the click
 * handler builds a blob and only then calls `downloadBlob`, which appends an
 * anchor and clicks it. A per-test `mockRestore()` puts jsdom's REAL `click` back
 * the instant a test ends, so any export still in flight lands on it. jsdom does
 * not implement the `download` attribute, so that click is a NAVIGATION, which it
 * schedules on a timer and then throws "Not implemented: navigation" from
 * `HTMLHyperlinkElementUtils`.
 *
 * Under a light run every export finishes inside its own test and the window is
 * never open. Under a loaded run (a full `cell:land`, where transform and import
 * dominate) exports spill past `afterEach` and the suite fails, which is what
 * rolled back a merge on 2026-08-18. The stub therefore has to outlive individual
 * tests; only its call record is per-test, so `afterEach` CLEARS it rather than
 * restoring it. `vi.restoreAllMocks()` is likewise narrowed, since it would undo
 * the prototype spy and reopen the same window.
 *
 * SubmissionRecord is a data-connected child (React Query + @api); it is mocked to
 * a marker here so this panel test stays isolated and only asserts that the panel
 * mounts it with the threaded ids. The record-flow assertions live in
 * SubmissionRecord.test.tsx.
 */

const {
  mockListGrants,
  mockGetGrant,
  mockSubmitGrantRpc,
  mockRecordAwardRpc,
  mockListVersions,
  mockListApprovals,
  mockCreateMilestone,
  mockRecordAuditEvent,
  mockExportTypesetPdfDocument,
} = vi.hoisted(() => ({
  mockListGrants: vi.fn(),
  mockGetGrant: vi.fn(),
  mockSubmitGrantRpc: vi.fn(),
  mockRecordAwardRpc: vi.fn(),
  mockListVersions: vi.fn(),
  mockListApprovals: vi.fn(),
  mockCreateMilestone: vi.fn(),
  mockRecordAuditEvent: vi.fn(),
  mockExportTypesetPdfDocument: vi.fn(),
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    grantsApi: {
      list: (nonprofitId: string) => mockListGrants(nonprofitId),
      get: (id: string) => mockGetGrant(id),
    },
    submitGrantApplicationRpc: (input: Record<string, unknown>) => mockSubmitGrantRpc(input),
    recordGrantAwardRpc: (input: Record<string, unknown>) => mockRecordAwardRpc(input),
    grantPackageVersionsApi: {
      listForApplication: (appId: string) => mockListVersions(appId),
    },
    grantApprovalsApi: {
      listForApplication: (appId: string) => mockListApprovals(appId),
    },
    grantMilestonesApi: {
      create: (payload: Record<string, unknown>) => mockCreateMilestone(payload),
    },
    grantAuditEventsApi: {
      recordEvent: (payload: Record<string, unknown>) => mockRecordAuditEvent(payload),
    },
    documentExportApi: {
      ...actual.documentExportApi,
      exportTypesetPdfDocument: (input: Record<string, unknown>) =>
        mockExportTypesetPdfDocument(input),
    },
  };
});

vi.mock('@features/funder-report', () => ({
  GrantReportExportButton: ({
    grantId,
    nonprofitId,
    grant,
  }: {
    grantId: string;
    nonprofitId: string;
    grant?: { title?: string | null } | null;
  }) => (
    <button
      type="button"
      data-testid="grant-report-export"
      data-grant-id={grantId}
      data-org-id={nonprofitId}
      data-grant-title={grant?.title ?? ''}
    >
      Grant report (PDF)
    </button>
  ),
}));

vi.mock('./SubmissionRecord', () => ({
  default: ({
    applicationId,
    nonprofitId,
  }: {
    applicationId: string;
    nonprofitId?: string | null;
  }) => (
    <div data-testid="submission-record" data-app={applicationId} data-org={nonprofitId ?? ''} />
  ),
}));

function allApprovedEvents(): ApprovalEvent[] {
  return (['grants_lead', 'program', 'finance', 'executive'] as const).map((role, idx) => ({
    id: `ev-${idx}`,
    applicationId: 'app1',
    reviewerRole: role,
    decision: 'approved',
    note: '',
    actorId: 'u1',
    orderIndex: idx,
    createdAt: '2026-10-01T00:00:00Z',
  }));
}

async function readDocxEntryFromBlob(blob: Blob, targetName: string): Promise<string> {
  const arrayBuffer =
    typeof blob.arrayBuffer === 'function'
      ? await blob.arrayBuffer()
      : await new Promise<ArrayBuffer>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as ArrayBuffer);
          reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'));
          reader.readAsArrayBuffer(blob);
        });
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

import ExportPanel from './ExportPanel';

describe('ExportPanel', () => {
  let clickSpy: ReturnType<typeof vi.spyOn>;
  let createUrlSpy: ReturnType<typeof vi.fn>;
  let lastCreatedBlob: Blob | null = null;

  beforeAll(() => {
    clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterAll(() => {
    clickSpy.mockRestore();
  });

  beforeEach(() => {
    lastCreatedBlob = null;
    createUrlSpy = vi.fn((blob: Blob) => {
      lastCreatedBlob = blob;
      return 'blob:mock';
    });
    Object.defineProperty(URL, 'createObjectURL', { value: createUrlSpy, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: vi.fn(), configurable: true });
    clickSpy.mockClear();
    mockListGrants.mockResolvedValue({ data: [], error: null });
    mockGetGrant.mockResolvedValue({ data: { id: 'app1', status: 'drafting' }, error: null });
    mockSubmitGrantRpc.mockResolvedValue({
      data: {
        application: { id: 'app1', nonprofit_id: 'org1', status: 'submitted' },
        submission: {
          id: 'sub-1',
          applicationId: 'app1',
          method: 'portal',
          submittedAt: '2026-10-01T01:00:00Z',
          confirmationNumber: null,
          packageHash: 'beef1234',
          actorId: 'u1',
          orderIndex: 0,
          createdAt: '2026-10-01T01:00:00Z',
        },
        milestone: {
          id: 'ms-follow-1',
          application_id: 'app1',
          title: 'Funder decision follow-up',
          due_date: '2027-02-15',
          status: 'pending',
        },
      },
      error: null,
    });
    mockRecordAwardRpc.mockResolvedValue({
      data: {
        application: {
          id: 'app1',
          nonprofit_id: 'org1',
          status: 'awarded',
          funder_name: 'Ford Foundation',
          title: 'Ford Foundation',
          grant_name: 'Ford Foundation',
          project_period_start: '2027-01-01',
          project_period_end: '2027-12-31',
          amount_requested: 80000,
          amount_awarded: 80000,
          restriction_type: 'temporarily_restricted',
          fund_id: 'fund-1',
        },
        fund: {
          id: 'fund-1',
          nonprofit_id: 'org1',
          name: 'Ford Foundation',
          type: 'temporarily',
          balance: 80000,
          net_asset_class: 'with_donor_restrictions',
          restriction_type: 'purpose',
        },
        transaction: {
          id: 'tx-1',
          nonprofit_id: 'org1',
          source: 'grant',
          external_id: 'grant-award:app1',
          transaction_type: 'income',
          transaction_date: '2027-01-01',
          amount: 80000,
          currency: 'USD',
          fund_type: 'temporarily_restricted',
          category: 'grant_revenue',
          grant_id: 'app1',
          status: 'approved',
        },
        milestones: [],
      },
      error: null,
    });
    mockListVersions.mockResolvedValue({ data: [], error: null });
    mockListApprovals.mockResolvedValue({ data: [], error: null });
    mockCreateMilestone.mockResolvedValue({ data: { id: 'ms-follow-1' }, error: null });
    mockRecordAuditEvent.mockResolvedValue({ error: null });
    mockExportTypesetPdfDocument.mockResolvedValue({
      data: {
        pdfBase64: btoa('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n%%EOF\n'),
        pdfBlob: new Blob(['%PDF-1.7\n%%EOF\n'], { type: 'application/pdf' }),
        pageCount: 2,
        primaryPageCount: 2,
        attachmentPageCount: 0,
        contentSha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        warnings: [],
      },
      error: null,
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const props = {
    applicationId: 'app1',
    nonprofitId: 'org1',
    title: 'Ford Foundation',
    organizationName: 'Riverbend Kitchen',
    questionAnswers: { need: { content: 'We serve families', word_count: 3 } },
    documentChecklist: [{ document_name: 'IRS letter', status: 'pending', required: true }],
  };

  it('renders the export actions, award-to-books section, and required-docs checklist', () => {
    render(<ExportPanel {...props} />);
    expect(screen.getByRole('heading', { name: 'Attachments and export' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Spreadsheet/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Narrative \(\.docx\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Narrative \(\.pdf\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Submission package/i })).toBeInTheDocument();
    expect(screen.getByTestId('award-to-books-section')).toBeInTheDocument();
    expect(screen.getByText('IRS letter')).toBeInTheDocument();
  });

  it('mounts SubmissionRecord with the threaded application and org ids', () => {
    render(<ExportPanel {...props} />);
    const marker = screen.getByTestId('submission-record');
    expect(marker).toHaveAttribute('data-app', 'app1');
    expect(marker).toHaveAttribute('data-org', 'org1');
  });

  it('frames empty export honestly', () => {
    render(<ExportPanel {...props} />);
    expect(
      screen.getByText(/an empty application still produces a valid file/i),
    ).toBeInTheDocument();
  });

  it('builds and downloads a spreadsheet on click (primary interaction)', async () => {
    render(<ExportPanel {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Spreadsheet/i }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
    expect(createUrlSpy).toHaveBeenCalled();
  });

  it('builds and downloads a PDF on click', async () => {
    render(<ExportPanel {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Narrative \(\.pdf\)/i }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
  });

  it('builds a submission package on click', async () => {
    render(<ExportPanel {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Submission package/i }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
  });

  it('builds a zero-fingerprint styled Word (.docx) twin on Narrative (.docx) click and renders clean zero-fingerprint print preview', async () => {
    render(<ExportPanel {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /Narrative \(\.docx\)/i }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
    expect(lastCreatedBlob).not.toBeNull();

    const coreXml = await readDocxEntryFromBlob(lastCreatedBlob!, 'docProps/core.xml');
    const docXml = await readDocxEntryFromBlob(lastCreatedBlob!, 'word/document.xml');
    expect(coreXml).toContain('<dc:creator>Riverbend Kitchen</dc:creator>');
    expect(coreXml).not.toMatch(/mind\s*light/i);
    expect(docXml).toContain('We serve families');
    expect(docXml).not.toMatch(/mind\s*light/i);

    fireEvent.click(screen.getByTestId('toggle-print-preview-btn'));
    const sheet = screen.getByTestId('packet-preview-sheet');
    const banner = screen.getByTestId('workspace-readiness-banner');
    expect(banner).toHaveTextContent(/Attachment: IRS letter/);
    expect(sheet.contains(banner)).toBe(false);
    expect(sheet.textContent).not.toMatch(/mind\s*light/i);
    expect(sheet.textContent).not.toContain('SHA-256');

    fireEvent.click(screen.getByRole('button', { name: 'Download Word (.docx)' }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(2));
  });

  it('keeps the anchor stub installed BETWEEN tests, so a late export never navigates', () => {
    const current = HTMLAnchorElement.prototype.click as unknown as { _isMockFunction?: boolean };
    expect(current._isMockFunction).toBe(true);
    expect(HTMLAnchorElement.prototype.click).toBe(clickSpy);
  });

  it('exports a valid file even with no answers', async () => {
    render(<ExportPanel applicationId="app1" title="Empty" questionAnswers={null} />);
    fireEvent.click(screen.getByRole('button', { name: /Spreadsheet/i }));
    await waitFor(() => expect(clickSpy).toHaveBeenCalled());
  });

  it('self-resolves grantId from applicationId or grantsApi.list when grantId prop is omitted', async () => {
    mockListGrants.mockResolvedValue({
      data: [{ id: 'grant-linked-77', application_id: 'app1', funder_name: 'Ford Foundation' }],
      error: null,
    });
    render(<ExportPanel {...props} />);
    const reportBtn = screen.getByTestId('grant-report-export');
    expect(reportBtn).toHaveAttribute('data-org-id', 'org1');
    await waitFor(() => expect(reportBtn).toHaveAttribute('data-grant-id', 'grant-linked-77'));
  });

  it('falls back to applicationId for GrantReportExportButton when no separate grant row exists', async () => {
    render(<ExportPanel {...props} />);
    await waitFor(() => expect(mockListGrants).toHaveBeenCalledWith('org1'));
    expect(screen.getByTestId('grant-report-export')).toHaveAttribute('data-grant-id', 'app1');
  });

  it('gates marking grant submitted until named human approvals and a locked package exist', async () => {
    render(<ExportPanel {...props} />);
    await waitFor(() => expect(mockListVersions).toHaveBeenCalledWith('app1'));
    const submitBtn = screen.getByTestId('mark-grant-submitted-btn');
    expect(submitBtn).toBeDisabled();
    expect(
      screen.getByText(/Named human sign-off in Review and Approval is required/i),
    ).toBeInTheDocument();
  });

  it('records status submitted via submitGrantApplicationRpc and seeds follow-up milestone once approved and locked', async () => {
    mockListVersions.mockResolvedValue({
      data: [
        {
          id: 'v1',
          applicationId: 'app1',
          version: 2,
          packageHash: 'beef1234',
          lockedBy: 'u1',
          lockedAt: '2026-10-01T00:00:00Z',
          answersSnapshot: null,
          approvalSummary: { readiness: 'approved' },
          orderIndex: 0,
          createdAt: '2026-10-01T00:00:00Z',
        },
      ],
      error: null,
    });
    mockListApprovals.mockResolvedValue({ data: allApprovedEvents(), error: null });

    render(<ExportPanel {...props} />);
    const submitBtn = await screen.findByTestId('mark-grant-submitted-btn');
    await waitFor(() => expect(submitBtn).toBeEnabled());

    pickCalendarDate(screen.getByLabelText('Expected decision date'), '2027-02-15');
    fireEvent.click(submitBtn);

    await waitFor(() =>
      expect(mockSubmitGrantRpc).toHaveBeenCalledWith({
        nonprofitId: 'org1',
        applicationId: 'app1',
        method: 'portal',
        packageHash: 'beef1234',
        followUpDueDate: '2027-02-15',
      }),
    );
    expect(await screen.findByTestId('approved-submission-receipt')).toHaveTextContent(
      /Recorded submitted status for Ford Foundation \(locked package v2, hash beef1234\) and scheduled decision follow-up for 2027-02-15/,
    );
  });

  it('immediately passes the awarded grant record into GrantReportExportButton when an award is recorded', async () => {
    render(<ExportPanel {...props} />);
    expect(screen.getByTestId('grant-report-export')).toHaveAttribute('data-grant-title', '');

    fireEvent.change(screen.getByLabelText('Award amount'), { target: { value: '80000' } });
    fireEvent.click(screen.getByTestId('record-award-to-books-btn'));

    await waitFor(() => expect(mockRecordAwardRpc).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByTestId('grant-report-export')).toHaveAttribute(
        'data-grant-title',
        'Ford Foundation',
      ),
    );
  });

  it('fails closed when submitGrantApplicationRpc returns an error without fake receipts', async () => {
    mockListVersions.mockResolvedValue({
      data: [
        {
          id: 'v1',
          applicationId: 'app1',
          version: 1,
          packageHash: 'abcd9999',
          lockedBy: 'u1',
          lockedAt: '2026-10-01T00:00:00Z',
          answersSnapshot: null,
          approvalSummary: { readiness: 'approved' },
          orderIndex: 0,
          createdAt: '2026-10-01T00:00:00Z',
        },
      ],
      error: null,
    });
    mockListApprovals.mockResolvedValue({ data: allApprovedEvents(), error: null });
    mockSubmitGrantRpc.mockResolvedValue({
      data: null,
      error: { message: 'Permission denied on nonprofit_grant_applications' },
    });

    render(<ExportPanel {...props} />);
    const submitBtn = await screen.findByTestId('mark-grant-submitted-btn');
    await waitFor(() => expect(submitBtn).toBeEnabled());

    fireEvent.click(screen.getByLabelText('Seed post-submission decision milestone'));
    fireEvent.click(submitBtn);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      /Could not mark grant submitted: Permission denied on nonprofit_grant_applications/,
    );
    expect(mockCreateMilestone).not.toHaveBeenCalled();
    expect(screen.queryByTestId('approved-submission-receipt')).toBeNull();
  });

  it('invokes zero-fingerprint document-export typesetter packet via @api and downloads PDF receipt', async () => {
    render(
      <ExportPanel
        {...props}
        documentChecklist={[
          { document_name: 'IRS letter', status: 'pending', required: true },
          {
            document_name: 'Audited financials',
            status: 'uploaded',
            bucket: 'nonprofit-assets',
            storage_path: 'org1/audit-2026.pdf',
            mime_type: 'application/pdf',
          },
        ]}
      />,
    );

    fireEvent.click(screen.getByTestId('zero-fingerprint-pdf-packet-btn'));
    await waitFor(() => expect(mockExportTypesetPdfDocument).toHaveBeenCalledTimes(1));

    const callArg = mockExportTypesetPdfDocument.mock.calls[0]?.[0] as {
      nonprofitId: string;
      document: {
        schemaVersion: number;
        meta: { zeroFingerprint: boolean; title: string };
        blocks: Array<{ type: string }>;
      };
      attachments: Array<{ label: string; bucket: string; path: string }>;
    };
    expect(callArg.nonprofitId).toBe('org1');
    expect(callArg.document.schemaVersion).toBe(1);
    expect(callArg.document.meta.zeroFingerprint).toBe(true);
    expect(callArg.document.blocks.every((b) => typeof b.type === 'string')).toBe(true);
    expect(callArg.attachments).toEqual([
      {
        label: 'Audited financials',
        bucket: 'nonprofit-assets',
        path: 'org1/audit-2026.pdf',
      },
    ]);

    await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId('typeset-packet-receipt')).toHaveTextContent(
      /Zero-fingerprint PDF packet exported \(2 pages, SHA-256 e3b0c44298fc\)/,
    );
  });

  it('fails closed and surfaces alert without downloading when document-export returns an error or org is missing', async () => {
    mockExportTypesetPdfDocument.mockResolvedValueOnce({
      data: null,
      error: new Error('Document typesetter service is not configured.'),
    });
    const { rerender } = render(<ExportPanel {...props} />);
    fireEvent.click(screen.getByTestId('zero-fingerprint-pdf-packet-btn'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Document typesetter service is not configured.',
    );
    expect(clickSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId('typeset-packet-receipt')).toBeNull();

    mockExportTypesetPdfDocument.mockClear();
    rerender(<ExportPanel {...props} nonprofitId={null} />);
    fireEvent.click(screen.getByTestId('zero-fingerprint-pdf-packet-btn'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Select an active nonprofit workspace to render a typeset PDF packet.',
    );
    expect(mockExportTypesetPdfDocument).not.toHaveBeenCalled();
  });
});
