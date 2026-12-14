import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const fetchDonations = vi.fn();
const fetchGrantApplications = vi.fn();
const listPillars = vi.fn();

vi.mock('@api', () => ({
  campaignsApi: {
    fetchDonations: (id: string) => fetchDonations(id),
    fetchGrantApplications: (id: string) => fetchGrantApplications(id),
  },
  missionLedger: {
    listPillars: (id: string) => listPillars(id),
  },
}));

import { useProgramWhyNow } from './useProgramWhyNow';

beforeEach(() => {
  fetchDonations.mockResolvedValue({ data: [], error: null });
  fetchGrantApplications.mockResolvedValue({ data: [], error: null });
  listPillars.mockResolvedValue({ data: [], error: null });
});

afterEach(() => {
  vi.clearAllMocks();
});

describe('useProgramWhyNow', () => {
  it('builds facts and a derived scale from real reads', async () => {
    fetchDonations.mockResolvedValue({ data: [{ amount: 20000 }, { amount: 22000 }], error: null });
    fetchGrantApplications.mockResolvedValue({
      data: [{ amount_requested: 60000 }, { amount_requested: 15000 }],
      error: null,
    });
    listPillars.mockResolvedValue({ data: [{}, {}, {}], error: null });

    const { result } = renderHook(() =>
      useProgramWhyNow({ nonprofitId: 'org-1', programs: [{ budget: 8000, category: 'food' }] }),
    );

    await waitFor(() => expect(result.current.loading).toBe(false));

    const ids = result.current.facts.map((f) => f.id);
    expect(ids).toContain('programs');
    expect(ids).toContain('raised');
    expect(ids).toContain('grants');
    expect(ids).toContain('pillars');
    expect(result.current.facts.find((f) => f.id === 'raised')?.value).toBe('$42,000');
    expect(result.current.scale.derived).toBe(true);
    expect(result.current.scale.max).toBe(100000);
  });

  it('yields empty facts and a default (derived:false) scale with no data', async () => {
    const { result } = renderHook(() => useProgramWhyNow({ nonprofitId: 'org-1', programs: [] }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.facts).toEqual([]);
    expect(result.current.scale.derived).toBe(false);
  });

  it('degrades to empty for a rejected read without throwing', async () => {
    fetchDonations.mockRejectedValue(new Error('network'));
    const { result } = renderHook(() => useProgramWhyNow({ nonprofitId: 'org-1', programs: [] }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.facts.find((f) => f.id === 'raised')).toBeUndefined();
  });

  it('caps template suggestions at three', async () => {
    const programs = [
      { category: 'food' },
      { category: 'health' },
      { category: 'housing' },
      { category: 'arts' },
    ];
    const { result } = renderHook(() => useProgramWhyNow({ nonprofitId: 'org-1', programs }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.suggestions.length).toBe(3);
  });
});
