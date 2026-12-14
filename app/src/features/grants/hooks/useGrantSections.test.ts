/**
 * useGrantSections — unit tests
 */
import { renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';

// Mock @api barrel before importing the hook
vi.mock('@api', () => ({
  grantsApi: {
    listSections: vi.fn(),
  },
}));

import { useGrantSections } from './useGrantSections';
import { grantsApi } from '@api';

const mockGrantsApi = grantsApi as { listSections: ReturnType<typeof vi.fn> };

const createWrapper = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
};

const makeSection = (overrides?: Partial<Record<string, unknown>>) => ({
  id: 'sec-1',
  application_id: 'app-1',
  nonprofit_id: 'np-1',
  order_index: 0,
  title: 'Project Narrative',
  question_text: 'Describe your project.',
  draft_content: null,
  page_limit: 5,
  word_limit: null,
  kind: 'narrative',
  status: 'not_started',
  source_context: null,
  approved_by: null,
  approved_at: null,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  ...overrides,
});

describe('useGrantSections', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns sections ordered by order_index on happy path', async () => {
    const sections = [
      makeSection({ id: 'sec-1', order_index: 0 }),
      makeSection({ id: 'sec-2', order_index: 1, title: 'Budget' }),
    ];
    mockGrantsApi.listSections.mockResolvedValue({ data: sections, error: null });

    const { result } = renderHook(() => useGrantSections('app-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.sections).toHaveLength(2);
    expect(result.current.sections[0].id).toBe('sec-1');
    expect(result.current.error).toBeNull();
  });

  it('returns empty array when no sections exist', async () => {
    mockGrantsApi.listSections.mockResolvedValue({ data: [], error: null });

    const { result } = renderHook(() => useGrantSections('app-empty'), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.sections).toHaveLength(0);
    expect(result.current.error).toBeNull();
  });

  it('surfaces error message on fetch failure', async () => {
    mockGrantsApi.listSections.mockResolvedValue({
      data: null,
      error: { message: 'Permission denied' },
    });

    const { result } = renderHook(() => useGrantSections('app-err'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Permission denied');
    expect(result.current.sections).toHaveLength(0);
  });

  it('does not fetch when applicationId is null', () => {
    const { result } = renderHook(() => useGrantSections(null), { wrapper: createWrapper() });
    expect(result.current.loading).toBe(false);
    expect(mockGrantsApi.listSections).not.toHaveBeenCalled();
  });
});
