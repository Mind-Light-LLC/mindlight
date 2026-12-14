import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { CountField } from './CountField';

function Harness({ initial = null }: { initial?: number | null }) {
  const [value, setValue] = React.useState<number | null>(initial);
  return (
    <>
      <CountField value={value} onChange={setValue} label="Staff" id="staff" />
      <output data-testid="value">{String(value)}</output>
    </>
  );
}

describe('CountField', () => {
  it('increments and decrements with the stepper buttons', () => {
    render(<Harness initial={2} />);
    fireEvent.click(screen.getByRole('button', { name: 'Increase Staff' }));
    expect(screen.getByTestId('value')).toHaveTextContent('3');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease Staff' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2');
  });

  it('floors at zero and disables decrement at zero', () => {
    render(<Harness initial={0} />);
    const decrease = screen.getByRole('button', { name: 'Decrease Staff' });
    expect(decrease).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Increase Staff' }));
    expect(screen.getByTestId('value')).toHaveTextContent('1');
  });

  it('accepts direct typing and maps an empty field to null', () => {
    render(<Harness initial={null} />);
    const input = screen.getByRole('spinbutton', { name: 'Staff' });
    fireEvent.change(input, { target: { value: '7' } });
    expect(screen.getByTestId('value')).toHaveTextContent('7');
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.getByTestId('value')).toHaveTextContent('null');
  });

  it('increments from an empty value as one', () => {
    render(<Harness initial={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Increase Staff' }));
    expect(screen.getByTestId('value')).toHaveTextContent('1');
  });
});
