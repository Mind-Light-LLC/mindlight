import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PlanGrid } from './PlanGrid';

vi.mock('@hooks/useStripePricing', () => ({
  ENTERPRISE_CALENDLY_URL: 'https://calendly.com/dishant-mindlight/30min',
  useStripePricing: () => ({
    tiers: [
      {
        id: 'free',
        name: 'Standard',
        price: '0',
        priceAnnual: '0',
        features: [{ label: 'Grant Search & Matching', included: true }],
      },
      {
        id: 'pro',
        name: 'Mind Light Pro',
        price: '250',
        priceAnnual: '2500',
        features: [{ label: 'Everything in Standard', included: true }],
        popular: true,
      },
      {
        id: 'pro_max',
        name: 'Mind Light Pro Max',
        price: '250',
        priceAnnual: '2500',
        features: [{ label: 'Everything in Pro', included: true }],
      },
      {
        id: 'enterprise',
        name: 'Enterprise',
        price: 'Reach out for pricing',
        priceAnnual: 'Reach out for pricing',
        features: [{ label: 'Everything in Pro', included: true }],
      },
    ],
    isLoading: false,
  }),
}));

const renderGrid = (over: Partial<Parameters<typeof PlanGrid>[0]> = {}) => {
  const onSelectPlan = vi.fn();
  const onManage = vi.fn();
  render(
    <PlanGrid
      currentPlan="pro"
      isRedirecting={false}
      onSelectPlan={onSelectPlan}
      onManage={onManage}
      {...over}
    />,
  );
  return { onSelectPlan, onManage };
};

describe('PlanGrid (compact cards + detail)', () => {
  it('renders three collapsed cards and no detail panel by default', () => {
    renderGrid();
    const cards = screen.getAllByRole('button', { expanded: false });
    expect(cards.length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText(/limits & quotas/i)).toBeNull();
    expect(screen.getByText('Current plan')).toBeTruthy();
  });

  it('opens the clicked plan detail and keeps the others closed', () => {
    renderGrid();
    fireEvent.click(screen.getByRole('button', { name: /mind light pro max/i }));
    const detail = screen.getByRole('region', { name: /pro max plan details/i });
    expect(detail).toBeTruthy();
    expect(screen.getAllByText(/limits & quotas/i)).toHaveLength(1);
    expect(screen.getByText('60M / month')).toBeTruthy();
  });

  it('switches the detail when another card is selected, and collapses on re-click', () => {
    renderGrid();
    const maxCard = screen.getByRole('button', { name: /mind light pro max/i });
    fireEvent.click(maxCard);
    fireEvent.click(screen.getByRole('button', { name: /standard/i }));
    expect(screen.getByRole('region', { name: /standard plan details/i })).toBeTruthy();
    expect(screen.queryByRole('region', { name: /pro max plan details/i })).toBeNull();
    const stdCard = screen.getByRole('button', { name: /standard/i, expanded: true });
    fireEvent.click(stdCard);
    expect(screen.queryByText(/limits & quotas/i)).toBeNull();
  });

  it('shows the current plan as non-actionable and routes downgrades through onSelectPlan', () => {
    const { onSelectPlan } = renderGrid();
    // The pro card is the only one carrying the "Current plan" badge in its name.
    fireEvent.click(screen.getByRole('button', { name: /current plan.*mind light pro/i }));
    expect(screen.getByRole('button', { name: /your current plan/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /standard/i, expanded: false }));
    fireEvent.click(screen.getByRole('button', { name: /downgrade to standard/i }));
    expect(onSelectPlan).toHaveBeenCalledWith('free', 'month');
  });

  it('annual toggle updates prices and passes the interval to checkout', () => {
    const { onSelectPlan } = renderGrid({ currentPlan: 'free' });
    fireEvent.click(screen.getByRole('button', { name: /annual/i }));
    expect(screen.getAllByText('$2,500').length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole('button', { name: /mind light pro max/i, expanded: false }));
    fireEvent.click(screen.getByRole('button', { name: /upgrade to mind light pro max/i }));
    expect(onSelectPlan).toHaveBeenCalledWith('pro_max', 'year');
  });

  it('treats a verified entitlement as the Enterprise billing tier', () => {
    renderGrid({ currentPlan: 'verified' });
    const enterpriseCard = screen.getByRole('button', { name: /enterprise/i });
    expect(enterpriseCard.textContent).toContain('Current plan');
  });

  it('opens the Mind Light scheduler inside the Enterprise detail panel', async () => {
    renderGrid();
    fireEvent.click(screen.getByRole('button', { name: /enterprise/i }));
    expect(screen.getByRole('region', { name: /enterprise plan details/i })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /choose a time to meet/i }));
    expect(
      await screen.findByRole('heading', { name: /enterprise · choose a time to meet/i }),
    ).toBeTruthy();
    expect(screen.getByRole('region', { name: /mind light scheduling/i })).toBeTruthy();
  });
});
