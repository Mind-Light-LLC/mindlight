import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

vi.mock('@api', () => ({
  grantDataTablesApi: {
    get: vi.fn(),
    upsert: vi.fn(),
  },
}));

import { useGrantDataTable } from './useGrantDataTable';
import { grantDataTablesApi } from '@api';

const mockApi = grantDataTablesApi as unknown as {
  get: ReturnType<typeof vi.fn>;
  upsert: ReturnType<typeof vi.fn>;
};

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
};

const args = { sectionId: 'sec-1', applicationId: 'app-1', nonprofitId: 'np-1' };

const makeRow = (over?: Record<string, unknown>) => ({
  id: 'dt-1',
  section_id: 'sec-1',
  application_id: 'app-1',
  nonprofit_id: 'np-1',
  title: null,
  columns: [{ key: 'amt', label: 'Amount', type: 'currency', totals: true }],
  rows: [{ amt: { raw: '100' } }],
  template_key: null,
  updated_by: 'user-1',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...over,
});

describe('useGrantDataTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads an existing table', async () => {
    mockApi.get.mockResolvedValue({ data: makeRow(), error: null });
    const { result } = renderHook(() => useGrantDataTable(args), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.columns).toHaveLength(1);
    expect(result.current.rows[0].amt.raw).toBe('100');
    expect(result.current.error).toBeNull();
  });

  it('treats a missing table as empty (null data)', async () => {
    mockApi.get.mockResolvedValue({ data: null, error: null });
    const { result } = renderHook(() => useGrantDataTable(args), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.table).toBeNull();
    expect(result.current.columns).toHaveLength(0);
    expect(result.current.rows).toHaveLength(0);
  });

  it('surfaces a load error', async () => {
    mockApi.get.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const { result } = renderHook(() => useGrantDataTable(args), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('boom');
  });

  it('upserts on addRow with the section conflict key threaded', async () => {
    mockApi.get.mockResolvedValue({ data: makeRow(), error: null });
    mockApi.upsert.mockImplementation(({ rows }: { rows: unknown[] }) =>
      Promise.resolve({ data: makeRow({ rows }), error: null }),
    );
    const { result } = renderHook(() => useGrantDataTable(args), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.addRow();
    });

    expect(mockApi.upsert).toHaveBeenCalledTimes(1);
    const call = mockApi.upsert.mock.calls[0][0];
    expect(call.section_id).toBe('sec-1');
    expect(call.application_id).toBe('app-1');
    expect(call.nonprofit_id).toBe('np-1');
    expect(call.rows).toHaveLength(2);
  });

  it('applyTemplate seeds columns and a single empty row', async () => {
    mockApi.get.mockResolvedValue({ data: null, error: null });
    mockApi.upsert.mockResolvedValue({ data: makeRow(), error: null });
    const { result } = renderHook(() => useGrantDataTable(args), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.applyTemplate('budget_simple');
    });

    const call = mockApi.upsert.mock.calls[0][0];
    expect(call.template_key).toBe('budget_simple');
    expect(call.columns.length).toBeGreaterThan(0);
    expect(call.rows).toHaveLength(1);
  });

  it('records a save error without throwing', async () => {
    mockApi.get.mockResolvedValue({ data: makeRow(), error: null });
    mockApi.upsert.mockResolvedValue({ data: null, error: { message: 'denied' } });
    const { result } = renderHook(() => useGrantDataTable(args), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await result.current.addRow();
    });

    expect(result.current.error).toBe('denied');
  });
});
