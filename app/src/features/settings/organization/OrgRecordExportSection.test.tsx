import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const exportMock = vi.hoisted(() => vi.fn());
const toastMock = vi.hoisted(() => ({
  info: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
const workspaceState = vi.hoisted(() => ({
  setDashboardTab: vi.fn(),
}));
const workspaceDataState = vi.hoisted(() => ({
  nonprofit: { id: 'org-1', name: 'Harbor Light' } as Record<string, unknown> | null,
  team: [] as Array<Record<string, unknown>>,
  refresh: vi.fn(),
  canManageOrganizationSettings: true,
}));

vi.mock('@api', () => ({
  orgDocumentsApi: {
    exportOrganizationRecord: exportMock,
  },
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMock,
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => workspaceState,
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => workspaceDataState,
}));

vi.mock('../shell/renderSettingsPanel', () => ({
  SettingsPanelContent: ({ activePanel }: { activePanel: string }) => (
    <div data-testid="active-settings-panel">{activePanel}</div>
  ),
}));

import SettingsView from '../SettingsView';
import { OrgRecordExportSection, buildOrgRecordExportFilename } from './OrgRecordExportSection';

describe('OrgRecordExportSection and settings:export routing', () => {
  let createObjectURLSpy: ReturnType<typeof vi.fn>;
  let revokeObjectURLSpy: ReturnType<typeof vi.fn>;
  let clickedDownload: string | null = null;
  let anchorClickSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    exportMock.mockReset();
    toastMock.info.mockReset();
    toastMock.success.mockReset();
    toastMock.error.mockReset();
    workspaceState.setDashboardTab.mockReset();
    workspaceDataState.canManageOrganizationSettings = true;
    workspaceDataState.nonprofit = { id: 'org-1', name: 'Harbor Light' };
    clickedDownload = null;

    createObjectURLSpy = vi.fn(() => 'blob:https://mindlight.studio/export-test');
    revokeObjectURLSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURLSpy,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURLSpy,
    });
    anchorClickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      clickedDownload = this.download;
    });
  });

  afterEach(() => {
    anchorClickSpy.mockRestore();
    cleanup();
  });

  it('builds deterministic mindlight-org-record-<slug>-<date>.json filenames', () => {
    expect(
      buildOrgRecordExportFilename(
        { id: 'org-1', name: 'Harbor Light Community' },
        '2026-11-29T20:15:00.000Z',
      ),
    ).toBe('mindlight-org-record-harbor-light-community-2026-11-29.json');
  });

  it('shows read-only governance note and withholds export button for non-admins', () => {
    render(
      <OrgRecordExportSection
        nonprofit={{ id: 'org-1', name: 'Harbor Light' }}
        canManage={false}
      />,
    );

    expect(screen.getByTestId('org-record-export-governance-note')).toHaveTextContent(
      /requires organization owner or administrator authority/i,
    );
    expect(screen.queryByRole('button', { name: /Export Organization Record/i })).toBeNull();
  });

  it('renders not-connected state when no active organization workspace is present', () => {
    render(<OrgRecordExportSection nonprofit={null} canManage />);
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Export Organization Record/i })).toBeNull();
  });

  it('exports the portable JSON bundle, downloads the file, and renders SHA-256 receipt and domain counts', async () => {
    const sha256 = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
    exportMock.mockResolvedValueOnce({
      data: {
        bundle: {
          schemaVersion: 2,
          nonprofitId: 'org-1',
          exportedAt: '2026-11-29T22:00:00.000Z',
          archiveId: 'arch-9',
          manifestVersion: 2,
          tablesExported: 3,
          totalRows: 19,
          tableCounts: { donors: 12, grants: 6, org: 1 },
          archiveSha256: sha256,
          bundleChecksum: sha256,
          signedUrl: null,
          storagePath: 'org-1/arch-9.zip',
          bytes: 2048,
          retentionDays: 100,
        },
        sha256,
        exportedAt: '2026-11-29T22:00:00.000Z',
        tableCounts: { donors: 12, grants: 6, org: 1 },
        totalRows: 19,
        tablesExported: 3,
        signedUrl: null,
      },
      error: null,
    });

    render(<OrgRecordExportSection nonprofit={{ id: 'org-1', name: 'Harbor Light' }} canManage />);

    fireEvent.click(screen.getByRole('button', { name: /Export Organization Record \(\.json\)/i }));

    await waitFor(() => {
      expect(screen.getByTestId('org-record-export-receipt')).toBeInTheDocument();
    });

    expect(exportMock).toHaveBeenCalledWith('org-1', { format: 'json' });
    expect(clickedDownload).toBe('mindlight-org-record-harbor-light-2026-11-29.json');
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('org-record-export-sha256')).toHaveTextContent(sha256);
    expect(screen.getByText(/3 tables, 19 total rows/)).toBeInTheDocument();
    expect(screen.getByText(/Donors:/)).toBeInTheDocument();
    expect(screen.getByText(/Grants:/)).toBeInTheDocument();
    expect(toastMock.success).toHaveBeenCalledTimes(1);
  });

  it('surfaces explicit alert error state and retry when export fails', async () => {
    exportMock.mockResolvedValueOnce({
      data: null,
      error: new Error('Export refused: row count reconciliation failed on donations'),
    });

    render(<OrgRecordExportSection nonprofit={{ id: 'org-1', name: 'Harbor Light' }} canManage />);

    fireEvent.click(screen.getByRole('button', { name: /Export Organization Record \(\.json\)/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Could not export organization record');
    expect(alert).toHaveTextContent('Export refused: row count reconciliation failed on donations');
    expect(toastMock.error).toHaveBeenCalledWith(
      'Export refused: row count reconciliation failed on donations',
    );
  });

  it('routes settings:export and settings:data-export to organization-profile for admins and gates non-admins', () => {
    const { rerender } = render(<SettingsView initialPanel="export" />);
    expect(screen.getByTestId('active-settings-panel')).toHaveTextContent('organization-profile');

    rerender(<SettingsView initialPanel="data-export" />);
    expect(screen.getByTestId('active-settings-panel')).toHaveTextContent('organization-profile');

    workspaceDataState.canManageOrganizationSettings = false;
    rerender(<SettingsView initialPanel="export" />);
    expect(screen.getByTestId('active-settings-panel')).toHaveTextContent('org-profile');
    expect(toastMock.info).toHaveBeenCalledTimes(1);
  });
});
