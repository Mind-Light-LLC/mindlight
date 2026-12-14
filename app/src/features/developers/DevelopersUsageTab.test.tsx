import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DevelopersUsageTab } from './DevelopersUsageTab';
import { mocks, resetMocks } from './__tests__/developersTestKit';

vi.mock('@api', () => ({
  developerApi: {
    getApiUsage: (...args: unknown[]) => mocks.getApiUsage(...args),
  },
}));

describe('DevelopersUsageTab', () => {
  beforeEach(() => {
    resetMocks();
  });

  it('renders empty state when there are zero calls in the window', async () => {
    mocks.getApiUsage.mockResolvedValue({
      data: {
        days: [],
        totals: { calls: 0, errors: 0, rateLimited: 0, medianLatencyMs: null },
        topRoutes: [],
        truncated: false,
      },
      error: null,
    });

    render(<DevelopersUsageTab nonprofitId="org-1" />);
    expect(await screen.findByText(/No API calls in the last 14 days/)).toBeInTheDocument();
  });

  it('renders totals, daily bars, and top routes when calls exist', async () => {
    mocks.getApiUsage.mockResolvedValue({
      data: {
        days: [{ day: '2026-11-28', calls: 12, errors: 1 }],
        totals: { calls: 12, errors: 1, rateLimited: 0, medianLatencyMs: 45 },
        topRoutes: [{ route: 'GET /v1/programs', calls: 12 }],
        truncated: true,
      },
      error: null,
    });

    render(<DevelopersUsageTab nonprofitId="org-1" />);
    expect(await screen.findByText('at least 12')).toBeInTheDocument();
    expect(screen.getByText('45 ms')).toBeInTheDocument();
    expect(screen.getByText('GET /v1/programs')).toBeInTheDocument();
  });
});
