import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DonutSvg, LegendRow } from './MoneyDonutPresentation';

const slice = {
  key: 'grants',
  label: 'Grants',
  amount: 10000,
  pct: 50,
  color: '#059669',
};

describe('MoneyDonutPresentation', () => {
  it('renders LegendRow with slice label', () => {
    render(<LegendRow s={slice} />);
    expect(screen.getByText('Grants')).toBeInTheDocument();
  });

  it('renders DonutSvg with ariaLabel', () => {
    render(<DonutSvg slices={[slice]} ariaLabel="Income breakdown" />);
    expect(screen.getByRole('img', { name: 'Income breakdown' })).toBeInTheDocument();
  });
});
