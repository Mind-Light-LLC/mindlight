import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeviceFocusCallouts } from './DeviceFocusCallouts';
import { DISCIPLINE_FOCUS_BUNDLES } from './disciplineFocusCallouts';

describe('DeviceFocusCallouts', () => {
  it('renders staggered laptop callouts and invokes onSelectCallout when clicked', () => {
    const onSelect = vi.fn();
    render(
      <DeviceFocusCallouts
        callouts={DISCIPLINE_FOCUS_BUNDLES.foundations.laptopCallouts}
        side="right"
        activeRoomIdx={0}
        onSelectCallout={onSelect}
      />,
    );

    const cardBtn = screen.getByRole('button', { name: /Clause-Verified Drawdowns/i });
    fireEvent.click(cardBtn);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'fnd-drawdowns', targetRoomIdx: 2 }),
    );
  });

  it('renders static phone callout cards when no click handler is provided', () => {
    render(
      <DeviceFocusCallouts
        callouts={DISCIPLINE_FOCUS_BUNDLES.donors_volunteers.phoneCallouts}
        side="left"
      />,
    );
    expect(screen.getByText('Live Apple Wallet Pass')).toBeInTheDocument();
  });
});
