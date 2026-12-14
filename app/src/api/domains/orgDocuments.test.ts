import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.hoisted(() => vi.fn());

vi.mock('@api/client', () => ({
  default: {
    invoke: invokeMock,
  },
}));

import {
  exportOrganizationRecord,
  orgDocumentsApi,
  serializeDeterministicJson,
} from './orgDocuments';

describe('orgDocumentsApi.exportOrganizationRecord', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  it('calls org-data-export and returns canonical bundle, SHA-256 digest, and domain counts', async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        id: 'arch-101',
        created_at: '2026-11-29T20:00:00.000Z',
        storage_path: 'org-1/arch-101.zip',
        manifest_version: 2,
        bytes: 18432,
        content_sha256: 'a'.repeat(64),
        bundleChecksum: 'b'.repeat(64),
        tablesExported: 4,
        totalRows: 27,
        retentionDays: 100,
        signedUrl: 'https://mindlight.studio/signed/arch-101.zip',
        tables: [
          { table: 'nonprofits', domain: 'org', rowCount: 1 },
          { table: 'donations', domain: 'donors', rowCount: 15 },
          { table: 'grant_applications', domain: 'grants', rowCount: 4 },
          { table: 'financial_transactions', domain: 'finance', rowCount: 7 },
        ],
      },
      error: null,
    });

    const res = await orgDocumentsApi.exportOrganizationRecord(' org-1 ', { format: 'json' });

    expect(invokeMock).toHaveBeenCalledWith('org-data-export', {
      action: 'create',
      nonprofitId: 'org-1',
      format: 'json',
    });
    expect(res.error).toBeNull();
    expect(res.data).not.toBeNull();
    expect(res.data?.exportedAt).toBe('2026-11-29T20:00:00.000Z');
    expect(res.data?.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(res.data?.tableCounts).toEqual({
      donors: 15,
      finance: 7,
      grants: 4,
      org: 1,
    });
    expect(res.data?.totalRows).toBe(27);
    expect(res.data?.tablesExported).toBe(4);

    // Deterministic SHA-256 matches the exact JSON bytes handed to downloaders,
    // regardless of source table ordering.
    invokeMock.mockResolvedValueOnce({
      data: {
        id: 'arch-101',
        created_at: '2026-11-29T20:00:00.000Z',
        storage_path: 'org-1/arch-101.zip',
        manifest_version: 2,
        bytes: 18432,
        content_sha256: 'a'.repeat(64),
        bundleChecksum: 'b'.repeat(64),
        tablesExported: 4,
        totalRows: 27,
        retentionDays: 100,
        signedUrl: 'https://mindlight.studio/signed/arch-101.zip',
        tables: [
          { domain: 'finance', rowCount: 7, table: 'financial_transactions' },
          { domain: 'org', rowCount: 1, table: 'nonprofits' },
          { domain: 'grants', rowCount: 4, table: 'grant_applications' },
          { domain: 'donors', rowCount: 15, table: 'donations' },
        ],
      },
      error: null,
    });
    const reordered = await exportOrganizationRecord('org-1');
    expect(reordered.data?.sha256).toBe(res.data?.sha256);
    expect(JSON.stringify(res.data?.bundle, null, 2)).toBe(
      serializeDeterministicJson(res.data?.bundle),
    );
  });

  it('handles production org-data-export summary response without per-table array', async () => {
    invokeMock.mockResolvedValueOnce({
      data: {
        id: 'arch-202',
        created_at: '2026-11-29T21:30:00.000Z',
        storage_path: 'org-2/arch-202.zip',
        manifest_version: 2,
        bytes: 4096,
        content_sha256: 'c'.repeat(64),
        bundleChecksum: 'd'.repeat(64),
        tablesExported: 88,
        totalRows: 312,
        retentionDays: 100,
        signedUrl: null,
      },
      error: null,
    });

    const res = await orgDocumentsApi.exportOrganizationRecord('org-2');
    expect(res.error).toBeNull();
    expect(res.data?.tablesExported).toBe(88);
    expect(res.data?.totalRows).toBe(312);
    expect(res.data?.tableCounts).toEqual({
      tables_exported: 88,
      total_rows: 312,
    });
    expect(res.data?.sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('fails closed when nonprofitId is blank without invoking the Edge function', async () => {
    const res = await orgDocumentsApi.exportOrganizationRecord('   ');
    expect(invokeMock).not.toHaveBeenCalled();
    expect(res.data).toBeNull();
    expect(res.error?.message).toMatch(/Organization ID is required/);
  });

  it('fails closed when org-data-export returns an error and never fabricates an empty bundle', async () => {
    invokeMock.mockResolvedValueOnce({
      data: null,
      error: new Error('Only an organization admin can export this workspace'),
    });

    const res = await orgDocumentsApi.exportOrganizationRecord('org-1');
    expect(res.data).toBeNull();
    expect(res.error?.message).toBe('Only an organization admin can export this workspace');
  });

  it('fails closed when org-data-export returns null or an unattested empty object', async () => {
    invokeMock.mockResolvedValueOnce({ data: null, error: null });
    const nullRes = await orgDocumentsApi.exportOrganizationRecord('org-1');
    expect(nullRes.data).toBeNull();
    expect(nullRes.error?.message).toMatch(/empty or invalid/);

    invokeMock.mockResolvedValueOnce({ data: {}, error: null });
    const emptyRes = await orgDocumentsApi.exportOrganizationRecord('org-1');
    expect(emptyRes.data).toBeNull();
    expect(emptyRes.error?.message).toMatch(/incomplete/);
  });
});
