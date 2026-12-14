import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

/**
 * FilesPanel is the centered Library pop-out. It renders nothing (and does not
 * fetch) while closed, and when open it reads `listLibraryItems`, groups via
 * `groupLibraryItems`, and lays the result out as discipline sections with an
 * honest empty state, a day/night toggle, and a glass document preview. @api is
 * stubbed so the test focuses on the pop-out's behaviour.
 */

const listMock = vi.fn();
const groupMock = vi.fn();
const uploadMock = vi.fn();

vi.mock('@api', () => ({
  listLibraryItems: (...args: unknown[]) => listMock(...args),
  groupLibraryItems: (...args: unknown[]) => groupMock(...args),
  uploadWorkspaceFile: (...args: unknown[]) => uploadMock(...args),
  integrationsApi: { commitCanonicalIntake: vi.fn() },
}));
vi.mock('@api/domains/googleWorkspace', () => ({
  default: {
    checkGoogleConnection: vi.fn().mockResolvedValue({ connected: false }),
    getGoogleAuthUrl: vi.fn(),
    readSyncedWorkspaceFileContent: vi.fn(),
  },
}));

// The pop-out reads only `themeMode` to seed its local day/night state.
// The receipt door (DR-007), mocked at the module boundary: the upload hook
// hands it to the upload guard.
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));
vi.mock('@contexts/ThemeContext', () => ({
  useTheme: () => ({ themeMode: 'light' }),
}));

import { fireEvent } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { FilesPanel } from './FilesPanel';

const ORG = { id: 'org', name: 'Test Org' };

beforeEach(() => {
  listMock.mockReset();
  groupMock.mockReset();
  uploadMock.mockReset();
});

describe('FilesPanel', () => {
  it('renders nothing and does not fetch while closed', () => {
    listMock.mockResolvedValue({ data: [], error: null });
    const { container } = render(<FilesPanel nonprofit={ORG} open={false} onClose={vi.fn()} />);
    expect(container.firstChild).toBeNull();
    expect(listMock).not.toHaveBeenCalled();
  });

  it('renders the Finder shell with a discipline rail when open', async () => {
    listMock.mockResolvedValue({ data: [{ id: 'x' }], error: null });
    groupMock.mockReturnValue({
      disciplines: [
        {
          discipline: 'development',
          label: 'Development',
          folders: [
            {
              folder: 'grant-proposals',
              folderLabel: 'Grant proposals',
              items: [
                {
                  id: 'program_artifact-a1',
                  kind: 'program_artifact',
                  title: 'Q2 grant',
                  discipline: 'development',
                  folder: 'grant-proposals',
                  folderLabel: 'Grant proposals',
                  createdAt: '2026-06-01',
                  url: null,
                  mimeType: null,
                  fileSizeBytes: null,
                  previewable: false,
                },
              ],
            },
          ],
        },
      ],
      unfiled: [],
    });

    render(<FilesPanel nonprofit={ORG} open onClose={vi.fn()} />);

    expect(await screen.findByText('Q2 grant')).toBeInTheDocument();
    expect(screen.getByTestId('files-panel')).toBeInTheDocument();
    // Three panes: source rail, grouped list, inspector.
    expect(screen.getByTestId('finder-shell')).toBeInTheDocument();
    expect(screen.getByTestId('finder-rail')).toBeInTheDocument();
    expect(screen.getByTestId('finder-list')).toBeInTheDocument();
    expect(screen.getByTestId('finder-inspector')).toBeInTheDocument();
    // The rail lists every discipline, so the shape is legible even at zero.
    expect(screen.getByRole('button', { name: /Development/ })).toBeInTheDocument();
    // Nothing is selected until the user picks a row.
    expect(screen.getByText('Select a file to see it here.')).toBeInTheDocument();
  });

  it('shows an honest empty state when open and empty', async () => {
    listMock.mockResolvedValue({ data: [], error: null });
    groupMock.mockReturnValue({ disciplines: [], unfiled: [] });

    render(<FilesPanel nonprofit={ORG} open onClose={vi.fn()} />);

    expect(await screen.findByTestId('files-empty')).toBeInTheDocument();
  });

  it('opens as a centered pop-out dialog with a day/night toggle', async () => {
    listMock.mockResolvedValue({ data: [], error: null });
    groupMock.mockReturnValue({ disciplines: [], unfiled: [] });

    render(<FilesPanel nonprofit={ORG} open onClose={vi.fn()} />);
    expect(await screen.findByRole('dialog', { name: 'Files' })).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: /night view/i });
    expect(document.querySelector("[data-files-modal='light']")).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(document.querySelector("[data-files-modal='dark']")).toBeInTheDocument();
  });

  it('opens the upload dialog ABOVE the Files window, not behind it', async () => {
    // The defect a customer hit live: she clicked Upload and saw nothing,
    // because the dialog rendered at z-index 1100 inside the workspace content
    // column while the Files window is a portalled modal at 11000.
    listMock.mockResolvedValue({ data: [], error: null });
    groupMock.mockReturnValue({ disciplines: [], unfiled: [] });

    render(<FilesPanel nonprofit={ORG} open onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Upload/i }));

    const upload = screen.getByTestId('files-upload-modal');
    const filesWindow = screen.getByRole('dialog', { name: 'Files' });
    const windowLayer = filesWindow.closest('[style*="z-index"]') as HTMLElement | null;

    // It escaped every stacking context by going straight to the body...
    expect(upload.parentElement).toBe(document.body);
    // ...and it outranks the window that opened it.
    expect(Number(upload.style.zIndex)).toBeGreaterThan(Number(windowLayer?.style.zIndex ?? 0));
    expect(Number(upload.style.zIndex)).toBe(zIndex.workspaceDialog);
  });

  it('selects into the inspector on row click, then opens the preview from there', async () => {
    listMock.mockResolvedValue({ data: [{ id: 'x' }], error: null });
    groupMock.mockReturnValue({
      disciplines: [],
      unfiled: [
        {
          id: 'doc-1',
          kind: 'artifact',
          title: 'Impact report.pdf',
          discipline: 'programs',
          folder: null,
          folderLabel: null,
          createdAt: '2026-06-18',
          url: 'https://example.com/report.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 20480,
          previewable: true,
        },
      ],
    });

    render(<FilesPanel nonprofit={ORG} open onClose={vi.fn()} />);

    // Clicking the row fills the inspector beside the list, not over it.
    fireEvent.click(await screen.findByText(/Impact report/));
    const inspector = screen.getByTestId('finder-inspector');
    expect(inspector).toHaveTextContent('Impact report');

    // The "Created"/"Saved" date renders in the viewer's local zone in both the
    // list column and the inspector (ground truth against the JS engine).
    const expectedDate = new Date('2026-06-18').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(screen.getByTestId('finder-list')).toHaveTextContent(expectedDate);
    expect(inspector).toHaveTextContent(expectedDate);

    // The preview is opened deliberately from the inspector.
    fireEvent.click(screen.getByRole('button', { name: /Open/i }));
    expect(
      await screen.findByRole('dialog', { name: /Preview Impact report/i }),
    ).toBeInTheDocument();
  });

  it('queues a multi-file batch immediately when files are dropped onto the FilesPanel body', async () => {
    listMock.mockResolvedValue({ data: [], error: null });
    groupMock.mockReturnValue({ disciplines: [], unfiled: [] });
    uploadMock.mockResolvedValue({ data: { id: 'wf-1' }, error: null });

    render(<FilesPanel nonprofit={ORG} open onClose={vi.fn()} />);
    const panel = await screen.findByTestId('files-panel');

    const files = [
      new File(['a,b\n1,2'], 'FY26 Budget.csv', { type: 'text/csv' }),
      new File(['proposal'], '2026 Grant Proposal.pdf', { type: 'application/pdf' }),
    ];
    fireEvent.drop(panel, { dataTransfer: { files } });

    expect(await screen.findByTestId('files-upload-modal')).toBeInTheDocument();
    expect(await screen.findAllByTestId('staged-batch-item')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: 'Upload 2 files' }));
    await screen.findByTestId('files-empty');
    await vi.waitFor(() => expect(uploadMock).toHaveBeenCalledTimes(2));
  });

  it('opens Google Workspace Sync modal from the header Google Sync button above Files', async () => {
    listMock.mockResolvedValue({ data: [], error: null });
    groupMock.mockReturnValue({ disciplines: [], unfiled: [] });

    render(<FilesPanel nonprofit={ORG} open onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: /Google Sync/i }));

    expect(await screen.findByTestId('google-workspace-sync-modal')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Google Workspace Sync' })).toBeInTheDocument();
  });
});
