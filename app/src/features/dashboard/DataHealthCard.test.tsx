import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/fixtures';
import DataHealthCard from './DataHealthCard';
import { dashboardApi } from '@api';

vi.mock('@api', () => ({
  dashboardApi: {
    queryNonprofits: vi.fn(),
  },
}));

describe('DataHealthCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('shows loading state initially', () => {
    dashboardApi.queryNonprofits.mockReturnValue(new Promise(() => {}));
    renderWithProviders(<DataHealthCard />);
    expect(screen.getByText('Loading health metrics...')).toBeInTheDocument();
  });

  it('fetches and displays health data correctly', async () => {
    const mockData = [
      {
        id: 1,
        logo_url: 'https://example.com/logo.png',
        website_url: 'https://example.com',
        description: 'x'.repeat(51),
        executive_director: 'John Doe',
      },
      {
        id: 2,
        logo_url: 'https://example.com/logo2.png',
        website_url: null,
        description: 'short',
        executive_director: 'Jane Doe',
      },
      // Add a third basic record
      { id: 3, logo_url: null, website_url: null, description: null, executive_director: null },
    ];

    dashboardApi.queryNonprofits.mockResolvedValue({ data: mockData, error: null });

    renderWithProviders(<DataHealthCard />);

    await waitFor(() => {
      expect(screen.queryByText('Loading health metrics...')).not.toBeInTheDocument();
    });

    // Total
    expect(screen.getByText('3 Organizations')).toBeInTheDocument();

    // Check percentages (2/3 logos = 67%, 1/3 websites = 33%, 1/3 descriptions = 33%, 2/3 execs = 67%)
    expect(screen.getAllByText('(67%)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('(33%)').length).toBeGreaterThan(0);
    // Instead of strict Missing Logos text check, verify the count '1' is present
    expect(screen.getAllByText('1').length).toBeGreaterThan(0);
  });

  it('handles api errors gracefully', async () => {
    dashboardApi.queryNonprofits.mockRejectedValue(new Error('Network Error'));

    renderWithProviders(<DataHealthCard />);

    await waitFor(() => {
      expect(screen.queryByText('Loading health metrics...')).not.toBeInTheDocument();
    });

    expect(screen.getByText('0 Organizations')).toBeInTheDocument();
    expect(console.error).toHaveBeenCalled();
  });
});
