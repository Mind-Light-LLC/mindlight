import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/fixtures';
import SystemVitalsCard from './SystemVitalsCard';
import * as systemHealth from '@utils/systemHealth';

vi.mock('@utils/systemHealth', () => ({
  checkSystemHealth: vi.fn(),
}));

describe('SystemVitalsCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders initial state correctly', () => {
    vi.spyOn(systemHealth, 'checkSystemHealth').mockResolvedValue({
      database: 'fetching...',
      latency: 0,
    });

    renderWithProviders(<SystemVitalsCard />);

    expect(screen.getByText('DB status')).toBeInTheDocument();
    expect(screen.getByText('Latency')).toBeInTheDocument();
  });

  it('fetches and updates health status on mount', async () => {
    vi.spyOn(systemHealth, 'checkSystemHealth').mockResolvedValue({
      database: 'online',
      latency: 45,
    });

    renderWithProviders(<SystemVitalsCard />);

    await waitFor(() => {
      expect(screen.getByText('ONLINE')).toBeInTheDocument();
      expect(screen.getByText('45ms')).toBeInTheDocument();
    });

    // The trend value 'Network pulse optimal' should show up since 45 < 100
    expect(screen.getByText('Network pulse optimal')).toBeInTheDocument();
  });

  it('shows HIGH trend when latency is above 100ms', async () => {
    vi.spyOn(systemHealth, 'checkSystemHealth').mockResolvedValue({
      database: 'degraded',
      latency: 150,
    });

    renderWithProviders(<SystemVitalsCard />);

    await waitFor(() => {
      expect(screen.getByText('DEGRADED')).toBeInTheDocument();
      expect(screen.getByText('150ms')).toBeInTheDocument();
      expect(screen.getByText('Network pulse high')).toBeInTheDocument();
    });
  });

  it('polls system health every 30 seconds', async () => {
    vi.useFakeTimers();
    const checkMock = vi.spyOn(systemHealth, 'checkSystemHealth').mockResolvedValue({
      database: 'online',
      latency: 20,
    });

    renderWithProviders(<SystemVitalsCard />);

    // Wait for the first fetch to complete implicitly or explicitly
    await vi.advanceTimersByTimeAsync(1);

    // 1 call on mount
    expect(checkMock).toHaveBeenCalledTimes(1);

    // Advance timers by 30 seconds
    await vi.advanceTimersByTimeAsync(30000);

    // Should be called again via setInterval
    expect(checkMock).toHaveBeenCalledTimes(2);
  });
});
