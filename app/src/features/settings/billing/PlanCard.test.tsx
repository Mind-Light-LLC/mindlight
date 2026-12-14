import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanCard } from './PlanCard';

describe('PlanCard', () => {
  afterEach(cleanup);

  it('renders plan name, usage tags, price, and current plan badge without lighthouse artwork', () => {
    const onToggle = vi.fn();
    const { container } = render(
      <PlanCard
        plan={{ id: 'pro', name: 'Mind Light Pro', price: 250, priceAnnual: 2500 }}
        interval="month"
        isCurrentPlan
        isExpanded={false}
        onToggle={onToggle}
      />,
    );

    expect(screen.getByText('Current plan')).toBeInTheDocument();
    expect(screen.getByText('Mind Light Pro')).toBeInTheDocument();
    expect(screen.getByText('Unlimited team members')).toBeInTheDocument();
    expect(screen.getByText('Kit authoring')).toBeInTheDocument();
    expect(screen.getByText('990 & Donor Intelligence')).toBeInTheDocument();
    expect(screen.getByText('$250')).toBeInTheDocument();
    // Only the ChevronDown icon svg should be rendered, no 72x56 Lighthouse SVG.
    expect(container.querySelector('svg[width="72"]')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Mind Light Pro/i }));
    expect(onToggle).toHaveBeenCalledWith('pro');
  });
});
