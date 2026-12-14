import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DevelopersAccessHeader } from './DevelopersAccessHeader';

const getApiAccess = vi.fn();

vi.mock('@api', () => ({
  developerApi: {
    getApiAccess: (...args: unknown[]) => getApiAccess(...args),
  },
}));

describe('DevelopersAccessHeader', () => {
  beforeEach(() => {
    getApiAccess.mockReset();
  });

  it('shows access status pills and docs link when ready', async () => {
    getApiAccess.mockResolvedValue({
      data: { switchEnabled: true, planTier: 'pro', planEligible: true },
      error: null,
    });

    render(<DevelopersAccessHeader nonprofitId="org-1" />);
    expect(await screen.findByText('Pro')).toBeInTheDocument();
    expect(screen.getByText('API included')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'API docs' })).toBeInTheDocument();
  });

  it('shows alert and retries on error', async () => {
    getApiAccess
      .mockResolvedValueOnce({ data: null, error: new Error('Network down') })
      .mockResolvedValueOnce({
        data: { switchEnabled: false, planTier: 'free', planEligible: false },
        error: null,
      });

    render(<DevelopersAccessHeader nonprofitId="org-1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Network down');
    fireEvent.click(screen.getByRole('button', { name: 'Retry access check' }));
    expect(await screen.findByText('Upgrade your plan')).toBeInTheDocument();
  });
});
