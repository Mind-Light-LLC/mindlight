import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LandingPricingSection } from './LandingPricingSection';

describe('LandingPricingSection', () => {
  it('toggles monthly and annual flat nonprofit pricing and invokes CTAs', () => {
    const onOpenSchedule = vi.fn();
    vi.stubGlobal('scrollTo', vi.fn());

    render(<LandingPricingSection reducedMotion onOpenSchedule={onOpenSchedule} />);

    expect(screen.getByText('$50')).toBeInTheDocument();
    expect(screen.getByText('$250')).toBeInTheDocument();

    const annualBtn = screen.getByRole('button', { name: /Annual/i });
    fireEvent.click(annualBtn);
    expect(annualBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('$42')).toBeInTheDocument();
    expect(screen.getByText('$208')).toBeInTheDocument();

    const monthlyBtn = screen.getByRole('button', { name: 'Monthly' });
    fireEvent.click(monthlyBtn);
    expect(monthlyBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('$50')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Get started' }));
    expect(window.scrollTo).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Schedule a meeting' }));
    expect(onOpenSchedule).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
  });

  it('switches pricing by audience tab, keyboard arrows, and synced hero activeRole', () => {
    const onOpenSchedule = vi.fn();
    const onSelectAudience = vi.fn();

    const { rerender } = render(
      <LandingPricingSection
        reducedMotion
        onOpenSchedule={onOpenSchedule}
        onSelectAudience={onSelectAudience}
      />,
    );

    // Click Foundations tab -> $0, $300, Custom
    fireEvent.click(screen.getByRole('tab', { name: 'Foundations' }));
    expect(onSelectAudience).toHaveBeenCalledWith('foundation');
    expect(screen.getByText('Mind Light Foundation')).toBeInTheDocument();
    expect(screen.getByText('$300')).toBeInTheDocument();
    expect(screen.queryByText('$250')).not.toBeInTheDocument();

    // Keyboard ArrowRight from Foundations -> Corporate ($300)
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Foundations' }), { key: 'ArrowRight' });
    expect(screen.getByText('Corporate Impact')).toBeInTheDocument();
    expect(screen.getByText('$300')).toBeInTheDocument();

    // Syncing hero activeRole to beneficiaries shows Free Forever ($0/forever) and hides billing toggle
    rerender(
      <LandingPricingSection
        reducedMotion
        onOpenSchedule={onOpenSchedule}
        activeRole="beneficiaries"
      />,
    );
    expect(screen.getByText('Free Forever')).toBeInTheDocument();
    expect(screen.getByText('/forever')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Billing interval' })).not.toBeInTheDocument();

    // Syncing hero activeRole to board shows Nonprofit pricing with board free-seat note
    rerender(
      <LandingPricingSection reducedMotion onOpenSchedule={onOpenSchedule} activeRole="board" />,
    );
    expect(
      screen.getByText(/Board member seats and fiduciary rooms are included free/i),
    ).toBeInTheDocument();
    expect(screen.getByText('$50')).toBeInTheDocument();
  });
});
