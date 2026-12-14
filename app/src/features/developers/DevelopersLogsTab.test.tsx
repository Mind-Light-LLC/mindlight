import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DevelopersLogsTab } from './DevelopersLogsTab';
import { keyFixture, mocks, requestFixture, resetMocks } from './__tests__/developersTestKit';

vi.mock('@api', () => ({
  developerApi: {
    listApiKeys: (...args: unknown[]) => mocks.listApiKeys(...args),
    listApiRequests: (...args: unknown[]) => mocks.listApiRequests(...args),
  },
}));

describe('DevelopersLogsTab', () => {
  beforeEach(() => {
    resetMocks();
  });

  it('renders loaded request log entries', async () => {
    mocks.listApiKeys.mockResolvedValue({ data: [keyFixture], error: null });
    mocks.listApiRequests.mockResolvedValue({
      data: { requests: [requestFixture('req-1', 200)], nextBefore: null },
      error: null,
    });

    render(<DevelopersLogsTab nonprofitId="org-1" />);
    expect(await screen.findByText(/\/v1\/programs/)).toBeInTheDocument();
    expect(screen.getByText('200')).toBeInTheDocument();
  });

  it('renders alert when request log loading fails', async () => {
    mocks.listApiRequests.mockResolvedValue({ data: null, error: new Error('Log load failed') });
    render(<DevelopersLogsTab nonprofitId="org-1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Log load failed');
  });
});
