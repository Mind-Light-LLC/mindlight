import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingPricingCard } from './LandingPricingCard';
import { buildPricingPlans } from './pricingPlansData';

describe('LandingPricingCard', () => {
  it('renders plan details and invokes onOpenSchedule for schedule actions', () => {
    const onOpenSchedule = vi.fn();
    const plans = buildPricingPlans(false);
    const schedulePlan = plans.find((p) => p.action === 'schedule') ?? plans[plans.length - 1];

    render(
      <LandingPricingCard
        audience="nonprofits"
        plan={schedulePlan}
        reducedMotion
        onOpenSchedule={onOpenSchedule}
      />,
    );

    expect(screen.getByText(schedulePlan.name)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: schedulePlan.cta }));
    expect(onOpenSchedule).toHaveBeenCalledTimes(1);
  });
});
