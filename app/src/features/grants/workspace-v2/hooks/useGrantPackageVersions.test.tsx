import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

/**
 * useGrantPackageVersions reads one application's locked versions and exposes a lock
 * mutation that invalidates the cache and emits a guarded audit event. These tests
 * mock `@api` and assert the read shape, the disabled-when-no-application behavior,
 * the lock path (threaded org scope, cache invalidation on success), the guarded
 * audit emit (a failing audit call does not fail the lock), and a lock error.
 */

vi.mock('@api', () => ({
  grantPackageVersionsApi: {
    listForApplication: vi.fn(),
    lockVersion: vi.fn(),
  },
  grantAuditEventsApi: {
    recordEvent: vi.fn(),
  },
}));

vi.mock('@lib/queryKeys', () => ({
  queryKeys: {
    grants: { packageVersions: (id: string) => ['grants', 'package-versions', id] },
  },
}));

vi.mock('../grant/export', () => ({
  shortPackageHash: (hash: string) => hash.slice(0, 12),
}));

import { grantPackageVersionsApi, grantAuditEventsApi } from '@api';
import { useGrantPackageVersions } from './useGrantPackageVersions';

const mockApi = grantPackageVersionsApi as unknown as {
  listForApplication: ReturnType<typeof vi.fn>;
  lockVersion: ReturnType<typeof vi.fn>;
};
const mockAudit = grantAuditEventsApi as unknown as {
  recordEvent: ReturnType<typeof vi.fn>;
};

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
};

const lockedRow = {
  id: 'v1',
  applicationId: 'app1',
  version: 1,
  packageHash: 'abcd1234beef',
  lockedBy: 'me',
  lockedAt: 't',
  answersSnapshot: null,
  approvalSummary: null,
  orderIndex: 0,
  createdAt: 't',
};

beforeEach(() => {
  vi.clearAllMocks();
  mockApi.listForApplication.mockResolvedValue({ data: [], error: null });
  mockApi.lockVersion.mockResolvedValue({ data: lockedRow, error: null });
  mockAudit.recordEvent.mockResolvedValue({ error: null });
});

describe('useGrantPackageVersions', () => {
  it('reports loading then empty', async () => {
    const { result } = renderHook(() => useGrantPackageVersions('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).toHaveBeenCalledWith('app1');
    expect(result.current.versions).toEqual([]);
  });

  it('does not query when there is no application id', async () => {
    const { result } = renderHook(() => useGrantPackageVersions(null, 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(mockApi.listForApplication).not.toHaveBeenCalled();
  });

  it('locks a version and invalidates the cache', async () => {
    const { result } = renderHook(() => useGrantPackageVersions('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    mockApi.listForApplication.mockClear();
    await act(async () => {
      await result.current.lock({ package_hash: 'abcd1234beef' });
    });
    expect(mockApi.lockVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        application_id: 'app1',
        nonprofit_id: 'org',
        package_hash: 'abcd1234beef',
      }),
    );
    expect(mockAudit.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event_type: 'approval' }),
    );
    await waitFor(() => expect(mockApi.listForApplication).toHaveBeenCalled());
  });

  it('does not fail the lock when the audit emit throws', async () => {
    mockAudit.recordEvent.mockRejectedValue(new Error('audit down'));
    const { result } = renderHook(() => useGrantPackageVersions('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    let resolved: unknown = 'unset';
    await act(async () => {
      resolved = await result.current.lock({ package_hash: 'abcd1234beef' });
    });
    expect(resolved).toEqual(lockedRow);
  });

  it('surfaces a lock error', async () => {
    mockApi.lockVersion.mockResolvedValue({ data: null, error: { message: 'collision' } });
    const { result } = renderHook(() => useGrantPackageVersions('app1', 'org'), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await expect(result.current.lock({ package_hash: 'h' })).rejects.toThrow('collision');
  });

  it('throws when locking without an organization in scope', async () => {
    const { result } = renderHook(() => useGrantPackageVersions('app1', null), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    await expect(result.current.lock({ package_hash: 'h' })).rejects.toThrow(
      'No organization in scope',
    );
  });
});
