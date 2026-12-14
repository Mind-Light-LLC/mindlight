import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClientProvider, QueryClient } from '@tanstack/react-query';
import { useGoals } from './useGoals';
import { financialsApi } from '@api';
import { calculateGoalProgress } from '@lib/financial';

vi.mock('@api', () => ({
  financialsApi: {
    listGoals: vi.fn(),
    createGoal: vi.fn(),
    updateGoal: vi.fn(),
    softDeleteGoal: vi.fn(),
  },
}));

vi.mock('./useCascadeMutation', () => ({
  useCascadeMutation: ({ mutationFn }) => ({
    mutateAsync: mutationFn,
  }),
}));

vi.mock('@lib/financial', () => ({
  calculateGoalProgress: vi.fn(() => ({
    totalTarget: 0,
    totalProgress: 0,
    overallPercentage: 50,
    goalCount: 0,
  })),
}));

const createWrapper = () => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};

describe('useGoals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    financialsApi.listGoals.mockResolvedValue({ data: [], error: null });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('returns empty state when no data exists', async () => {
    const { result } = renderHook(() => useGoals('np-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.loading).toBe(false);
    expect(result.current.goals).toEqual([]);
    expect(result.current.isEmpty).toBe(true);
    expect(result.current.hasData).toBe(false);
    expect(calculateGoalProgress).toHaveBeenCalledWith([]);
    expect(result.current.stats.overallPercentage).toBe(50);
  });

  it('returns goals when API has data', async () => {
    financialsApi.listGoals.mockResolvedValue({
      data: [{ id: 'g-1', name: 'Campaign' }],
      error: null,
    });

    const { result } = renderHook(() => useGoals('np-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.goals.length).toBe(1);
    expect(result.current.goals[0].name).toBe('Campaign');
  });

  it('treats table error as empty array (table not ready)', async () => {
    financialsApi.listGoals.mockResolvedValue({
      data: null,
      error: { message: 'relation does not exist' },
    });

    const { result } = renderHook(() => useGoals('np-1'), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.goals).toEqual([]);
    expect(console.warn).toHaveBeenCalled();
  });

  it('addGoal creates goal successfully', async () => {
    financialsApi.createGoal.mockResolvedValue({ data: { id: 'g-1' }, error: null });

    const { result } = renderHook(() => useGoals('np-1'), { wrapper: createWrapper() });

    const res = await result.current.addGoal({ name: 'New Goal' });

    expect(financialsApi.createGoal).toHaveBeenCalled();
    expect(res.success).toBe(true);
    expect(res.data).toBeDefined();
  });

  it('addGoal handles error gracefully', async () => {
    financialsApi.createGoal.mockResolvedValue({
      data: null,
      error: new Error('Failed to create'),
    });

    const { result } = renderHook(() => useGoals('np-1'), { wrapper: createWrapper() });

    const res = await result.current.addGoal({ name: 'New Goal' });

    expect(res.success).toBe(false);
    expect(res.error).toBe('Failed to create');
  });

  it('updateGoal updates successfully', async () => {
    financialsApi.updateGoal.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useGoals('np-1'), { wrapper: createWrapper() });

    const res = await result.current.updateGoal('g-1', { name: 'Updated' });

    expect(financialsApi.updateGoal).toHaveBeenCalledWith('g-1', { name: 'Updated' });
    expect(res.success).toBe(true);
  });

  it('updateProgress proxies to updateGoal', async () => {
    financialsApi.updateGoal.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useGoals('np-1'), { wrapper: createWrapper() });

    await result.current.updateProgress('g-1', 1000);

    expect(financialsApi.updateGoal).toHaveBeenCalledWith('g-1', { current_amount: 1000 });
  });

  it('deleteGoal soft-deletes via status', async () => {
    financialsApi.softDeleteGoal.mockResolvedValue({ error: null });

    const { result } = renderHook(() => useGoals('np-1'), { wrapper: createWrapper() });

    const res = await result.current.deleteGoal('g-1');

    expect(financialsApi.softDeleteGoal).toHaveBeenCalledWith('g-1');
    expect(res.success).toBe(true);
  });
});
