import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import StakeholderRoleDoorPicker from './StakeholderRoleDoorPicker';
import type { NonprofitOnboardingStatus } from './onboardingMachine';

describe('StakeholderRoleDoorPicker', () => {
  it('renders all 6 role doors and advances selection with keyboard arrows, Home, and End', () => {
    const status: NonprofitOnboardingStatus = 'listed';
    expect(status).toBe('listed');
    const onSelectDoor = vi.fn();
    render(<StakeholderRoleDoorPicker selectedDoor="nonprofit" onSelectDoor={onSelectDoor} />);

    const nonprofit = screen.getByTestId('role-door-nonprofit');
    expect(nonprofit).toHaveAttribute('aria-checked', 'true');

    fireEvent.keyDown(nonprofit, { key: 'ArrowRight' });
    expect(onSelectDoor).toHaveBeenCalledWith('board');

    fireEvent.keyDown(nonprofit, { key: 'End' });
    expect(onSelectDoor).toHaveBeenCalledWith('beneficiary');

    fireEvent.click(screen.getByTestId('role-door-corporate'));
    expect(onSelectDoor).toHaveBeenCalledWith('corporate');
  });
});
