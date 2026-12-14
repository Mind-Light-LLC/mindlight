import { beforeEach, describe, expect, it, vi } from 'vitest';

const exportMock = vi.hoisted(() => vi.fn());

vi.mock('../../../orgDocuments', () => ({
  orgDocumentsApi: {
    exportOrganizationRecord: exportMock,
  },
}));

import { teamHandlers } from '../team';

describe('teamHandlers.org_record_export', () => {
  beforeEach(() => {
    exportMock.mockReset();
  });

  it('refuses execution before card approval without calling exportOrganizationRecord', async () => {
    const res = await teamHandlers.org_record_export({}, 'org-1');
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/only after it is approved/);
    expect(exportMock).not.toHaveBeenCalled();
  });

  it('refuses when no active organization id is provided', async () => {
    const res = await teamHandlers.org_record_export({ executeImmediately: true }, '   ');
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/No active organization workspace/);
    expect(exportMock).not.toHaveBeenCalled();
  });

  it('fails closed when orgDocumentsApi.exportOrganizationRecord returns an error', async () => {
    exportMock.mockResolvedValueOnce({
      data: null,
      error: new Error('Only an organization admin can export this workspace'),
    });

    const res = await teamHandlers.org_record_export({ executeImmediately: true }, 'org-1');
    expect(exportMock).toHaveBeenCalledWith('org-1', { format: 'json' });
    expect(res.success).toBe(false);
    expect(res.data).toBeNull();
    expect(res.message).toContain('Only an organization admin can export this workspace');
  });

  it('exports the portable record after approval and returns SHA-256 verification receipt', async () => {
    const sha256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
    exportMock.mockResolvedValueOnce({
      data: {
        bundle: {
          schemaVersion: 2,
          nonprofitId: 'org-1',
          exportedAt: '2026-11-29T23:00:00.000Z',
          archiveId: 'arch-77',
          manifestVersion: 2,
          tablesExported: 5,
          totalRows: 42,
          tableCounts: { donors: 20, finance: 11, grants: 10, org: 1 },
          archiveSha256: sha256,
          bundleChecksum: sha256,
          signedUrl: null,
          storagePath: 'org-1/arch-77.zip',
          bytes: 8192,
          retentionDays: 100,
        },
        sha256,
        exportedAt: '2026-11-29T23:00:00.000Z',
        tableCounts: { donors: 20, finance: 11, grants: 10, org: 1 },
        totalRows: 42,
        tablesExported: 5,
        signedUrl: null,
      },
      error: null,
    });

    const res = await teamHandlers.org_record_export({ executeImmediately: true }, 'org-1');
    expect(exportMock).toHaveBeenCalledWith('org-1', { format: 'json' });
    expect(res.success).toBe(true);
    expect((res.data as { sha256: string }).sha256).toBe(sha256);
    expect(res.message).toContain('5 tables');
    expect(res.message).toContain('42 total rows');
    expect(res.message).toContain(sha256);
  });
});
