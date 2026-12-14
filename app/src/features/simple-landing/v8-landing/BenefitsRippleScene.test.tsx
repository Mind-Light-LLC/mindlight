import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BenefitsRippleScene } from './BenefitsRippleScene';

describe('BenefitsRippleScene', () => {
  it('renders a recorded workspace event syncing across 4 connected surfaces', () => {
    render(<BenefitsRippleScene />);

    expect(screen.getByTestId('pillar-visual-benefits')).toBeInTheDocument();
    expect(screen.getByText(/Saturday Pantry closed · 142 households served/i)).toBeInTheDocument();
    expect(screen.getByText('CA Youth Grant Narrative')).toBeInTheDocument();
    expect(screen.getByText('Neighbor Wallet Passes')).toBeInTheDocument();
  });

  it('switches to another recorded event and updates all 4 connected surfaces', () => {
    render(<BenefitsRippleScene />);

    fireEvent.click(screen.getByRole('tab', { name: /Autumn Supper/i }));
    expect(screen.getByText(/Autumn Supper gifts settled/i)).toBeInTheDocument();
    expect(screen.getByText('QuickBooks Class 01')).toBeInTheDocument();
    expect(screen.getByText('Employer Match Queue')).toBeInTheDocument();
  });
});
