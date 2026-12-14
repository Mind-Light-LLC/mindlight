import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockUpdate = vi.fn();
const mockQueryResult: {
  rows: Array<Record<string, unknown>>;
  error: { message: string } | null;
} = {
  rows: [],
  error: null,
};

vi.mock('@api', () => {
  const makeBuilder = () => {
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      order: vi.fn(() => builder),
      limit: vi.fn(() => builder),
      then: (
        resolve: (val: {
          data: Array<Record<string, unknown>>;
          error: { message: string } | null;
        }) => unknown,
      ) => Promise.resolve(resolve({ data: mockQueryResult.rows, error: mockQueryResult.error })),
    };
    return builder;
  };
  return {
    api: {
      supabase: {
        from: vi.fn(() => makeBuilder()),
      },
    },
    volunteerOpportunitiesApi: {
      update: (...args: unknown[]) => mockUpdate(...args),
    },
  };
});

vi.mock('./blueprint/OpportunityCreateSheet', () => ({
  OpportunityCreateSheet: () => null,
}));

vi.mock('./promote-subtab/SignupPageCard', () => ({
  default: () => <div data-testid="signup-page-card" />,
}));

import OpportunitiesSubtab from './OpportunitiesSubtab';

describe('OpportunitiesSubtab & OpportunityCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cleanup();
    mockQueryResult.error = null;
    mockQueryResult.rows = [
      {
        id: 'opp-food-1',
        title: 'Wednesday Community Food Drive',
        description: 'Sort donations and pack grocery boxes for families.',
        category: 'food_distribution',
        status: 'draft',
        start_date: '2026-12-16',
        location: 'San Lorenzo Family Help Center',
        address: '450 Paseo Grande',
        city: 'San Lorenzo',
        state: 'CA',
        zip: '94580',
        is_virtual: false,
        volunteers_needed: 10,
        volunteers_filled: 2,
        requirements: 'Closed-toe shoes required; able to lift 20 lbs.',
        recurrence_details: { startTime: '8:00 AM', endTime: '5:00 PM' },
      },
    ];
  });

  it('displays shift window, street address, Good-to-know requirements, Publish Live, and Copy Signup Link', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(
      <OpportunitiesSubtab nonprofit={{ id: 'np-slz', name: 'San Lorenzo Family Help Center' }} />,
    );

    await waitFor(() => expect(screen.getByText('Wednesday Community Food Drive')).toBeTruthy());
    expect(screen.getByText(/8:00 AM - 5:00 PM/)).toBeTruthy();
    expect(
      screen.getByText(/San Lorenzo Family Help Center, 450 Paseo Grande, San Lorenzo, CA, 94580/),
    ).toBeTruthy();
    expect(screen.getByText(/Closed-toe shoes required; able to lift 20 lbs\./)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Copy Signup Link/i }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/volunteer/np-slz?opportunity=opp-food-1`,
      ),
    );

    mockUpdate.mockResolvedValueOnce({ data: { id: 'opp-food-1', status: 'active' }, error: null });
    mockQueryResult.rows = [{ ...mockQueryResult.rows[0], status: 'active' }];
    fireEvent.click(screen.getByRole('button', { name: 'Publish Live' }));

    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith('opp-food-1', { status: 'active' }),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Move to Draft' })).toBeTruthy());
  });

  it('surfaces update errors in an accessible alert banner', async () => {
    mockUpdate.mockResolvedValueOnce({
      data: null,
      error: new Error('Permission denied on volunteer_opportunities'),
    });

    render(
      <OpportunitiesSubtab nonprofit={{ id: 'np-slz', name: 'San Lorenzo Family Help Center' }} />,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Publish Live' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Publish Live' }));

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.getByRole('alert').textContent).toContain(
      'Permission denied on volunteer_opportunities',
    );
  });
});
