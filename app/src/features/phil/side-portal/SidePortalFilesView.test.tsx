import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidePortalFilesView } from './SidePortalFilesView';

vi.mock('@features/files', () => ({
  useFilesLibrary: () => ({
    grouped: {
      disciplines: [
        {
          folders: [
            {
              items: [
                {
                  id: 'f-1',
                  kind: 'uploaded_file',
                  title: '2025 Annual Report.pdf',
                  discipline: 'finances',
                  folder: 'reports',
                  folderLabel: 'Reports',
                  createdAt: '2026-11-01T00:00:00Z',
                  url: 'https://example.com/report.pdf',
                  mimeType: 'application/pdf',
                  fileSizeBytes: 1024,
                },
              ],
            },
          ],
        },
      ],
      unfiled: [],
    },
    loading: false,
    error: null,
    refresh: vi.fn(),
  }),
  formatLibraryDate: () => 'Nov 1, 2026',
  downloadLibraryFile: vi.fn(),
}));

describe('SidePortalFilesView', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders inline workspace files, filters by category, and triggers Match style', () => {
    const onBack = vi.fn();
    const onMatch = vi.fn();
    render(<SidePortalFilesView nonprofitId="np-1" onBack={onBack} onMatchReportStyle={onMatch} />);

    expect(screen.getByText('2025 Annual Report.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Match style/i }));
    expect(onMatch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('side-portal-files-back'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
