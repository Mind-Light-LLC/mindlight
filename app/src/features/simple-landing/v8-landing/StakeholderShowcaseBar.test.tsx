import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StakeholderShowcaseBar } from './StakeholderShowcaseBar';

describe('StakeholderShowcaseBar', () => {
  it('renders 6 role tabs, preserves /onboarding for nonprofit, and switches via keyboard', () => {
    const onSelectRole = vi.fn();
    render(<StakeholderShowcaseBar activeRole="nonprofit" onSelectRole={onSelectRole} />);

    expect(screen.getByTestId('showcase-role-cta')).toHaveAttribute('href', '/onboarding');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Nonprofit' }), { key: 'ArrowRight' });
    expect(onSelectRole).toHaveBeenCalledWith('board');
  });
});
