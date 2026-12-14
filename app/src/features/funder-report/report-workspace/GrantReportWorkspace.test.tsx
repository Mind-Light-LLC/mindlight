import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useQuery } from '@tanstack/react-query';
import type { DocumentThemeStatus, ReportSnapshot, SavedReportRevision } from '@features/artifacts';
import { useDocumentTheme } from '@features/artifacts';
import { grantsApi, orgReportArtifactsApi } from '@api';
import { prepareGrantDraft } from './ui/reportDraft';
import { readReport, saveReport } from './ui/reportRequests';
import { downloadSavedReport } from './reportDownloads';
import { GrantReportWorkspace } from './GrantReportWorkspace';

vi.mock('@api', () => ({ grantsApi: { list: vi.fn() }, orgReportArtifactsApi: { list: vi.fn() } }));
vi.mock('@tanstack/react-query', () => ({ useQuery: vi.fn() }));
vi.mock('@features/artifacts', () => {
  class ReportEditorSaveError extends Error {}
  return {
    ReportEditorSaveError,
    ReportEditor: ({
      revision,
      onSave,
      onExport,
      onRefresh,
      onRevisionChange,
    }: {
      revision: SavedReportRevision;
      onSave(input: {
        revision: SavedReportRevision;
        doc: ReportSnapshot;
        requestId: string;
        action: 'save';
      }): Promise<SavedReportRevision>;
      onExport(revision: SavedReportRevision, format: 'pdf'): Promise<void>;
      onRefresh?: () => Promise<ReportSnapshot>;
      onRevisionChange?(revision: SavedReportRevision): void;
    }) => (
      <>
        <p>Report editor, version {revision.version}</p>
        <button
          type="button"
          onClick={() =>
            void onSave({
              revision,
              doc: revision.doc,
              requestId: 'save-1',
              action: 'save',
            }).then(onRevisionChange)
          }
        >
          Save through editor
        </button>
        <button type="button" onClick={() => void onExport(revision, 'pdf')}>
          Export PDF through editor
        </button>
        {onRefresh && <button type="button">Refresh sources through editor</button>}
      </>
    ),
    useDocumentTheme: vi.fn(),
  };
});
vi.mock('./ui/reportDraft', () => ({ prepareGrantDraft: vi.fn() }));
vi.mock('./ui/reportRequests', () => ({
  makeCreateRequest: vi.fn((doc: ReportSnapshot, requestId: string) => ({
    nonprofitId: 'org-1',
    artifactId: 'report-1',
    expectedVersion: 0,
    requestId,
    action: 'save',
    doc,
  })),
  readReport: vi.fn(),
  saveReport: vi.fn(),
}));
vi.mock('./reportDownloads', () => ({
  downloadSavedReport: vi.fn(),
  previewSavedReport: vi.fn(),
}));
vi.mock('./ui/GrantReportSetup', () => ({
  GrantReportSetup: ({ onPrepare }: { onPrepare: () => void }) => (
    <button type="button" onClick={onPrepare}>
      Prepare draft for review
    </button>
  ),
}));

function saved(version = 1): SavedReportRevision {
  return {
    artifactId: 'report-1',
    nonprofitId: 'org-1',
    checkpointId: 'checkpoint-1',
    version,
    savedAt: '2026-09-09T12:00:00Z',
    actorId: 'staff-1',
    doc: {} as ReportSnapshot,
  };
}

const theme: DocumentThemeStatus = {
  theme: {
    orgName: 'Example nonprofit',
    logoUrl: null,
    accent: '#137c4b',
    accentInk: '#106a40',
    fontHeading: 'Liberation Sans',
    fontBody: 'Liberation Sans',
    ground: '#ffffff',
    ink: '#14110b',
  },
  loading: false,
  error: null,
};

function grants(rows: unknown[] = [], error?: string) {
  return {
    data: rows,
    isLoading: false,
    error: error ? new Error(error) : null,
  } as ReturnType<typeof useQuery>;
}

describe('GrantReportWorkspace', () => {
  beforeEach(() => {
    vi.mocked(useDocumentTheme).mockReturnValue(theme);
    vi.mocked(useQuery).mockReturnValue(grants());
    vi.mocked(grantsApi.list).mockResolvedValue({ data: [], error: null });
    vi.mocked(orgReportArtifactsApi.list).mockResolvedValue({
      data: [],
      hasMore: false,
      error: null,
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('does not read report records until an organization is available', () => {
    render(<GrantReportWorkspace nonprofitId={null} organizationName="" actorId="staff-1" />);

    expect(
      screen.getByText('Choose an organization before preparing or opening a report.'),
    ).toBeVisible();
    expect(orgReportArtifactsApi.list).not.toHaveBeenCalled();
  });

  it('does not read organization data until an active actor is available', () => {
    render(
      <GrantReportWorkspace
        nonprofitId="org-1"
        organizationName="Example nonprofit"
        actorId={null}
      />,
    );

    expect(screen.getByText('Sign in again before preparing or opening a report.')).toBeVisible();
    expect(useQuery).not.toHaveBeenCalled();
    expect(useDocumentTheme).not.toHaveBeenCalled();
    expect(orgReportArtifactsApi.list).not.toHaveBeenCalled();
  });

  it('reopens a saved report from the organization-scoped list', async () => {
    vi.mocked(orgReportArtifactsApi.list).mockResolvedValue({
      data: [
        {
          id: 'report-1',
          title: 'Q1 grant report',
          version: 2,
          updated_at: '2026-09-09T12:00:00Z',
        },
      ],
      hasMore: false,
      error: null,
    });
    vi.mocked(readReport).mockResolvedValue(saved(2));

    render(
      <GrantReportWorkspace
        nonprofitId="org-1"
        organizationName="Example nonprofit"
        actorId="staff-1"
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Q1 grant report, version 2' }));
    expect(await screen.findByText('Report editor, version 2')).toBeVisible();
    expect(readReport).toHaveBeenCalledWith('org-1', 'report-1');
  });

  it('opens the report a door elsewhere names, once per id, without a click', async () => {
    vi.mocked(orgReportArtifactsApi.list).mockResolvedValue({
      data: [{ id: 'board-1', title: 'Board package, August 2026', version: 1, updated_at: null }],
      hasMore: false,
      error: null,
    });
    vi.mocked(readReport).mockResolvedValue({ ...saved(1), artifactId: 'board-1' });
    const callsBefore = vi.mocked(readReport).mock.calls.length;

    const { rerender } = render(
      <GrantReportWorkspace
        nonprofitId="org-1"
        organizationName="Example nonprofit"
        actorId="staff-1"
        initialArtifactId="board-1"
      />,
    );

    expect(await screen.findByText('Report editor, version 1')).toBeVisible();
    expect(readReport).toHaveBeenCalledWith('org-1', 'board-1');
    expect(vi.mocked(readReport).mock.calls.length).toBe(callsBefore + 1);

    rerender(
      <GrantReportWorkspace
        nonprofitId="org-1"
        organizationName="Example nonprofit"
        actorId="staff-1"
        initialArtifactId="board-1"
      />,
    );
    expect(vi.mocked(readReport).mock.calls.length).toBe(callsBefore + 1);
  });

  it('keeps a failed report-list read distinct from an empty list and lets staff retry', async () => {
    vi.mocked(orgReportArtifactsApi.list).mockResolvedValue({
      data: [],
      hasMore: false,
      error: { code: 'retry', message: 'Network interrupted.' },
    });

    render(
      <GrantReportWorkspace
        nonprofitId="org-1"
        organizationName="Example nonprofit"
        actorId="staff-1"
      />,
    );

    expect(await screen.findByText(/Saved reports could not be loaded/)).toBeVisible();
    expect(screen.queryByText(/No saved reports yet/)).not.toBeInTheDocument();
    const callsBeforeRetry = vi.mocked(orgReportArtifactsApi.list).mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading reports' }));
    await waitFor(() =>
      expect(orgReportArtifactsApi.list).toHaveBeenCalledTimes(callsBeforeRetry + 1),
    );
  });

  it('hands an awarded grant to the existing guarded draft builder', async () => {
    vi.mocked(useQuery).mockReturnValue(
      grants([
        {
          id: 'grant-1',
          status: 'awarded',
          title: 'Learning grant',
          funder_name: 'Example funder',
        },
      ]),
    );
    vi.stubGlobal('crypto', { randomUUID: vi.fn(() => 'report-1') });
    vi.mocked(prepareGrantDraft).mockResolvedValue({ doc: {} as ReportSnapshot, issues: [] });

    render(
      <GrantReportWorkspace
        nonprofitId="org-1"
        organizationName="Example nonprofit"
        actorId="staff-1"
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Prepare grant report' }));
    fireEvent.click(screen.getByRole('button', { name: 'Prepare draft for review' }));
    expect(await screen.findByText('Report editor, version 0')).toBeVisible();
    expect(prepareGrantDraft).toHaveBeenCalledWith(
      expect.objectContaining({ awardedGrantIds: ['grant-1'] }),
      expect.anything(),
      'report-1',
      null,
    );
  });

  it('wires prepare, save, reopen and saved-revision export through the workspace', async () => {
    vi.mocked(useQuery).mockReturnValue(
      grants([
        {
          id: 'grant-1',
          status: 'awarded',
          title: 'Learning grant',
          funder_name: 'Example funder',
        },
      ]),
    );
    vi.mocked(orgReportArtifactsApi.list).mockResolvedValue({
      data: [
        {
          id: 'report-1',
          title: 'Q1 grant report',
          version: 1,
          updated_at: '2026-09-09T12:00:00Z',
        },
      ],
      hasMore: false,
      error: null,
    });
    vi.stubGlobal('crypto', { randomUUID: vi.fn(() => 'report-1') });
    vi.mocked(prepareGrantDraft).mockResolvedValue({ doc: {} as ReportSnapshot, issues: [] });
    vi.mocked(saveReport).mockResolvedValue(saved());
    vi.mocked(readReport).mockResolvedValue(saved());

    render(
      <GrantReportWorkspace
        nonprofitId="org-1"
        organizationName="Example nonprofit"
        actorId="staff-1"
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Prepare grant report' }));
    fireEvent.click(screen.getByRole('button', { name: 'Prepare draft for review' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Save through editor' }));

    await waitFor(() => expect(screen.getByText('Report editor, version 1')).toBeVisible());
    expect(screen.getByRole('button', { name: 'Refresh sources through editor' })).toBeVisible();
    expect(saveReport).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofitId: 'org-1',
        artifactId: 'report-1',
        expectedVersion: 0,
        requestId: 'save-1',
        action: 'save',
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Back to reports' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Q1 grant report, version 1' }));
    await waitFor(() => expect(readReport).toHaveBeenCalledWith('org-1', 'report-1'));
    fireEvent.click(await screen.findByRole('button', { name: 'Export PDF through editor' }));
    await waitFor(() => expect(downloadSavedReport).toHaveBeenCalledWith(saved(), 'pdf', null));
  });

  it('prints the organization letterhead on every export when the record is given', async () => {
    vi.mocked(orgReportArtifactsApi.list).mockResolvedValue({
      data: [{ id: 'report-1', title: 'Q1 grant report', version: 2, updated_at: null }],
      hasMore: false,
      error: null,
    });
    vi.mocked(readReport).mockResolvedValue(saved(2));

    render(
      <GrantReportWorkspace
        nonprofitId="org-1"
        organizationName="Example nonprofit"
        actorId="staff-1"
        nonprofit={{
          id: 'org-1',
          name: 'Example nonprofit',
          ein: '00-0000000',
          city: 'Riverbend',
          state: 'CO',
          report_standards: { preparer: { name: 'A. Rivera', title: 'Finance Manager' } },
        }}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Q1 grant report, version 2' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Export PDF through editor' }));
    await waitFor(() =>
      expect(downloadSavedReport).toHaveBeenCalledWith(
        saved(2),
        'pdf',
        expect.objectContaining({
          displayName: 'Example nonprofit',
          ein: '00-0000000',
          addressLine: 'Riverbend, CO',
          standards: expect.objectContaining({
            preparer: { name: 'A. Rivera', title: 'Finance Manager' },
          }),
        }),
      ),
    );
  });

  it('does not offer draft setup when awarded grant access fails', async () => {
    vi.mocked(useQuery).mockReturnValue(grants([], 'Membership could not be verified.'));

    render(
      <GrantReportWorkspace
        nonprofitId="org-1"
        organizationName="Example nonprofit"
        actorId="staff-1"
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Prepare grant report' }));

    expect(await screen.findByText(/Awarded grants could not be loaded/)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Prepare draft for review' }),
    ).not.toBeInTheDocument();
  });
});
