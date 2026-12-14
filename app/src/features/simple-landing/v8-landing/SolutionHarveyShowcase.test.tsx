import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SolutionHarveyShowcase } from './SolutionHarveyShowcase';

describe('SolutionHarveyShowcase', () => {
  it('renders the flipped Harvey-style workflow showcase and switches active previews', () => {
    render(<SolutionHarveyShowcase slug="nonprofits" />);

    expect(screen.getByTestId('solution-harvey-showcase-nonprofits')).toBeInTheDocument();
    expect(screen.getByText('Grant Writing & Citations')).toBeInTheDocument();
    expect(screen.getByText('CA_Youth_Family_Grant_Draft.pdf')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Restricted Fund Protection/i }));
    expect(screen.getByText('QuickBooks_Class_02_Ledger')).toBeInTheDocument();
  });
});
