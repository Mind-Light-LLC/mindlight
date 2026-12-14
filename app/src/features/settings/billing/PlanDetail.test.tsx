import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PlanDetail } from './PlanDetail';
import type { PlanTier } from './planCatalog';

const proPlan: PlanTier = {
  id: 'pro',
  name: 'Mind Light Pro',
  price: '250',
  priceAnnual: '2500',
  features: [
    { label: 'Everything in Plus', included: true },
    { label: 'Custom API integration', included: false },
  ],
};

const enterprisePlan: PlanTier = {
  id: 'enterprise',
  name: 'Enterprise',
  price: 'Reach out for pricing',
  priceAnnual: 'Reach out for pricing',
  features: ['Custom organization usage capacity', 'Dedicated onboarding support'],
};

const freePlan: PlanTier = {
  id: 'free',
  name: 'Standard',
  price: '0',
  priceAnnual: '0',
  features: ['Unlimited team members'],
};

describe('PlanDetail', () => {
  it('renders upgrade action and limits for a paid plan', () => {
    const onSelectPlan = vi.fn();
    const onManage = vi.fn();
    render(
      <PlanDetail
        plan={proPlan}
        interval="month"
        currentPlan="free"
        isRedirecting={false}
        onSelectPlan={onSelectPlan}
        onManage={onManage}
      />,
    );

    expect(screen.getByRole('region', { name: /mind light pro plan details/i })).toBeTruthy();
    expect(screen.getByText('$250')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /upgrade to mind light pro/i }));
    expect(onSelectPlan).toHaveBeenCalledWith('pro', 'month');
  });

  it('renders current plan state and Manage on Stripe for paid current plan', () => {
    const onSelectPlan = vi.fn();
    const onManage = vi.fn();
    render(
      <PlanDetail
        plan={proPlan}
        interval="year"
        currentPlan="pro"
        isRedirecting={false}
        onSelectPlan={onSelectPlan}
        onManage={onManage}
      />,
    );

    expect(screen.getByRole('button', { name: /your current plan/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /manage on stripe/i }));
    expect(onManage).toHaveBeenCalledTimes(1);
  });

  it('renders downgrade action for free plan when on a paid tier', () => {
    const onSelectPlan = vi.fn();
    const onManage = vi.fn();
    render(
      <PlanDetail
        plan={freePlan}
        interval="month"
        currentPlan="pro"
        isRedirecting={false}
        onSelectPlan={onSelectPlan}
        onManage={onManage}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /downgrade to standard/i }));
    expect(onSelectPlan).toHaveBeenCalledWith('free', 'month');
  });

  it('toggles the inline Calendly scheduler for Enterprise', async () => {
    const onSelectPlan = vi.fn();
    const onManage = vi.fn();
    render(
      <PlanDetail
        plan={enterprisePlan}
        interval="month"
        currentPlan="free"
        isRedirecting={false}
        onSelectPlan={onSelectPlan}
        onManage={onManage}
      />,
    );

    expect(screen.getByText('Reach out for pricing')).toBeTruthy();
    const cta = screen.getByRole('button', { name: /choose a time to meet/i });
    expect(cta.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(cta);
    expect(cta.getAttribute('aria-expanded')).toBe('true');
    expect(
      await screen.findByRole('heading', { name: /enterprise · choose a time to meet/i }),
    ).toBeTruthy();
  });
});
