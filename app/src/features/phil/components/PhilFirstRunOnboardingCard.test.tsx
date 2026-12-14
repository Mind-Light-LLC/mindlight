import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FALLBACK_TIERS } from '@hooks/useStripePricing';
import PhilFirstRunOnboardingCard from './PhilFirstRunOnboardingCard';

describe('PhilFirstRunOnboardingCard (Phil Workspace Setup)', () => {
  it('keeps 990 programs unconfirmed until the person checks them, and does not invent a role', () => {
    const onSubmit = vi.fn();
    render(
      <PhilFirstRunOnboardingCard
        nonprofitName="Rivertown Youth Collective"
        discoveredPrograms={[
          {
            name: 'After-School Mentorship',
            description: 'Weekly tutoring and mentorship for middle school youth.',
            source: 'irs_990',
          },
        ]}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByText(/Set up Rivertown Youth Collective with Phil/i)).toBeTruthy();
    expect(screen.getByText('IRS Form 990')).toBeTruthy();
    expect(screen.getByDisplayValue('After-School Mentorship')).toBeTruthy();
    expect(
      screen.getByRole('checkbox', { name: /Confirm After-School Mentorship/i }),
    ).not.toBeChecked();
    const plus = FALLBACK_TIERS.find((tier) => tier.id === 'plus');
    expect(screen.getByTestId('phil-setup-plan-plus')).toHaveTextContent(`$${String(plus?.price)}`);
    expect(screen.queryByText(/30 Phil turns/i)).toBeNull();

    fireEvent.click(screen.getByTestId('phil-setup-tool-quickbooks'));
    fireEvent.click(screen.getByTestId('phil-setup-submit'));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        jobTitle: '',
        department: '',
        programs: [],
        selectedTools: ['quickbooks'],
        selectedPlanTier: 'free',
      }),
    );
    expect(onSubmit.mock.calls[0][0].jobTitle).not.toBe('Administrator');
    expect(onSubmit.mock.calls[0][0].department).not.toBe('Operations & Programs');

    fireEvent.click(screen.getByRole('checkbox', { name: /Confirm After-School Mentorship/i }));
    fireEvent.click(screen.getByTestId('phil-setup-submit'));

    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        programs: [
          expect.objectContaining({
            name: 'After-School Mentorship',
            description: 'Weekly tutoring and mentorship for middle school youth.',
            source: 'irs_990',
            confirmed: true,
          }),
        ],
      }),
    );
  });

  it('captures custom programs, recurring vendor subscriptions, and plan tier selection', () => {
    const onSubmit = vi.fn();
    render(
      <PhilFirstRunOnboardingCard nonprofitName="Cedar Community Services" onSubmit={onSubmit} />,
    );

    fireEvent.change(screen.getByTestId('phil-setup-job-title'), {
      target: { value: 'Program Director' },
    });
    fireEvent.change(screen.getByTestId('phil-setup-department'), {
      target: { value: 'Programs' },
    });
    fireEvent.change(screen.getByTestId('phil-setup-program-name-0'), {
      target: { value: 'Community Food Pantry' },
    });
    fireEvent.change(screen.getByTestId('phil-setup-program-desc-0'), {
      target: { value: 'Weekly grocery distribution for 200 households' },
    });

    fireEvent.click(screen.getByTestId('phil-setup-tool-littlegreenlight'));
    fireEvent.click(screen.getByTestId('phil-setup-tool-stripe'));

    fireEvent.change(screen.getByTestId('phil-setup-sub-vendor-0'), {
      target: { value: 'Little Green Light' },
    });
    fireEvent.change(screen.getByTestId('phil-setup-sub-amount-0'), {
      target: { value: '45' },
    });

    fireEvent.click(screen.getByTestId('phil-setup-plan-plus'));
    fireEvent.click(screen.getByTestId('phil-setup-submit'));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        jobTitle: 'Program Director',
        department: 'Programs',
        programs: [
          expect.objectContaining({
            name: 'Community Food Pantry',
            description: 'Weekly grocery distribution for 200 households',
          }),
        ],
        selectedTools: ['littlegreenlight', 'stripe'],
        recurringSubscriptions: [
          expect.objectContaining({
            vendor: 'Little Green Light',
            amount: '45',
            cadence: 'monthly',
          }),
        ],
        selectedPlanTier: 'plus',
      }),
    );
  });
});
