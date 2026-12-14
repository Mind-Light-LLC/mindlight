import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import PlansGrid from './PlansGrid';

describe('PlansGrid', () => {
  it('renders all four plans including Enterprise and handles plan selection', async () => {
    const handlePlanSelect = vi.fn();
    render(
      <PlansGrid
        currentPlan="free"
        currentRank={0}
        isAdmin={true}
        isRedirecting={false}
        handlePlanSelect={handlePlanSelect}
      />,
    );

    expect(screen.getByText('Standard')).toBeTruthy();
    expect(screen.getByText('Mind Light Plus')).toBeTruthy();
    expect(screen.getByText('Mind Light Pro')).toBeTruthy();
    expect(screen.getByText('Enterprise')).toBeTruthy();
    expect(screen.getByText('Reach out for pricing')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /upgrade to mind light pro$/i }));
    expect(handlePlanSelect).toHaveBeenCalledWith('pro');

    fireEvent.click(screen.getByRole('button', { name: /choose a time to meet/i }));
    expect(await screen.findByText(/enterprise · choose a time to meet/i)).toBeTruthy();
  });

  it('disables plan changes for non-admin users', () => {
    const handlePlanSelect = vi.fn();
    render(
      <PlansGrid
        currentPlan="pro"
        currentRank={2}
        isAdmin={false}
        isRedirecting={false}
        handlePlanSelect={handlePlanSelect}
      />,
    );

    const downgradeBtn = screen.getByRole('button', { name: /downgrade to standard/i });
    expect(downgradeBtn).toBeDisabled();
    fireEvent.click(downgradeBtn);
    expect(handlePlanSelect).not.toHaveBeenCalled();
  });
});
