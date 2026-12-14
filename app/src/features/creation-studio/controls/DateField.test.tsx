import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { DateField } from './DateField';

const REFERENCE = new Date(2026, 6, 22); // 22 July 2026 (local)

function Harness() {
  const [value, setValue] = React.useState<string | null>(null);
  return (
    <>
      <DateField
        value={value}
        onChange={setValue}
        label="Start date"
        id="start"
        referenceDate={REFERENCE}
      />
      <output data-testid="value">{String(value)}</output>
    </>
  );
}

describe('DateField', () => {
  it('sets an ISO date from the Next month preset chip', () => {
    render(<Harness />);
    const chip = screen.getByRole('button', { name: 'Next month' });
    expect(chip).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(chip);
    expect(screen.getByTestId('value')).toHaveTextContent('2026-08-01');
    expect(chip).toHaveAttribute('aria-pressed', 'true');
  });

  it('sets the quarter start from the This quarter preset chip', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'This quarter' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-07-01');
  });

  it('sets an ISO date from the calendar', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Start date' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Year' }));
    fireEvent.click(screen.getByRole('option', { name: '2026' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Month' }));
    fireEvent.click(screen.getByRole('option', { name: 'September' }));
    fireEvent.click(screen.getByRole('button', { name: '15' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-09-15');
  });

  it('clears back to null', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'This quarter' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-07-01');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByTestId('value')).toHaveTextContent('null');
  });
});
