import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';

vi.mock('@api', () => ({
  philLlmHealthApi: {
    fetch: vi.fn(),
  },
}));

import { philLlmHealthApi } from '@api';
import PhilLlmHealthWidget from '../PhilLlmHealthWidget';

const fetchMock = philLlmHealthApi.fetch as unknown as ReturnType<typeof vi.fn>;

describe('PhilLlmHealthWidget', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders loading then ready state with the three sections', async () => {
    fetchMock.mockResolvedValueOnce({
      nonprofit_id: 'np_abc',
      success_count: 19,
      failure_count: 1,
      total_count: 20,
      success_rate: 0.95,
      total_cost_usd_estimate: 0.5,
      bucket_breakdown: { success: 19, network: 1 },
    });

    render(<PhilLlmHealthWidget nonprofitId="np_abc" />);

    expect(screen.getByTestId('phil-llm-health-loading')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId('phil-llm-health-ready')).toBeTruthy();
    });

    expect(screen.getByTestId('phil-llm-health-success-rate')).toBeTruthy();
    expect(screen.getByTestId('phil-llm-health-buckets')).toBeTruthy();
    expect(screen.getByTestId('phil-llm-health-cost')).toBeTruthy();

    // Hourly projection is 4x the 15-minute window estimate.
    expect(screen.getByText('$2.00')).toBeTruthy();
  });

  it('renders the empty state when fetch returns null', async () => {
    fetchMock.mockResolvedValueOnce(null);

    render(<PhilLlmHealthWidget nonprofitId="np_abc" />);

    await waitFor(() => {
      expect(screen.getByTestId('phil-llm-health-empty')).toBeTruthy();
    });
  });

  it('renders the error state on fetch failure with a retry button', async () => {
    fetchMock.mockRejectedValueOnce(new Error('rls denied'));

    render(<PhilLlmHealthWidget nonprofitId="np_abc" />);

    await waitFor(() => {
      expect(screen.getByTestId('phil-llm-health-error')).toBeTruthy();
    });

    expect(screen.getByText(/rls denied/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /retry/i })).toBeTruthy();
  });

  it('polls on the configured refresh interval', async () => {
    fetchMock.mockResolvedValue({
      nonprofit_id: 'np_abc',
      success_count: 10,
      failure_count: 0,
      total_count: 10,
      success_rate: 1,
      total_cost_usd_estimate: 0.01,
      bucket_breakdown: { success: 10 },
    });

    render(<PhilLlmHealthWidget nonprofitId="np_abc" refreshMs={1000} />);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  it('shows amber color when success rate is below threshold', async () => {
    fetchMock.mockResolvedValueOnce({
      nonprofit_id: 'np_abc',
      success_count: 80,
      failure_count: 20,
      total_count: 100,
      success_rate: 0.8,
      total_cost_usd_estimate: 1.0,
      bucket_breakdown: { success: 80, llm_provider: 15, network: 5 },
    });

    render(<PhilLlmHealthWidget nonprofitId="np_abc" />);

    await waitFor(() => {
      expect(screen.getByTestId('phil-llm-health-ready')).toBeTruthy();
    });

    const rateNode = screen.getByText('80.0%');
    expect(rateNode.className).toContain('toneWarn');
  });
});
