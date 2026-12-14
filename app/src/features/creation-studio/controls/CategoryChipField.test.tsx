import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { CategoryChipField, type CategoryOption } from './CategoryChipField';

const OPTIONS: CategoryOption[] = [
  { value: 'food', label: 'Food security' },
  { value: 'health', label: 'Health' },
  { value: 'youth', label: 'Youth' },
];

function Harness() {
  const [value, setValue] = React.useState<string | null>(null);
  return (
    <>
      <CategoryChipField value={value} onChange={setValue} options={OPTIONS} label="Category" />
      <output data-testid="value">{String(value)}</output>
    </>
  );
}

describe('CategoryChipField', () => {
  it('renders the supplied taxonomy', () => {
    render(<Harness />);
    OPTIONS.forEach((option) => {
      expect(screen.getByRole('button', { name: option.label })).toBeInTheDocument();
    });
  });

  it('single-selects and toggles aria-pressed', () => {
    render(<Harness />);
    const food = screen.getByRole('button', { name: 'Food security' });
    const health = screen.getByRole('button', { name: 'Health' });
    fireEvent.click(food);
    expect(food).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('value')).toHaveTextContent('food');
    fireEvent.click(health);
    expect(food).toHaveAttribute('aria-pressed', 'false');
    expect(health).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('value')).toHaveTextContent('health');
  });

  it('clears the selection when the active chip is clicked again', () => {
    render(<Harness />);
    const food = screen.getByRole('button', { name: 'Food security' });
    fireEvent.click(food);
    fireEvent.click(food);
    expect(food).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('value')).toHaveTextContent('null');
  });
});
