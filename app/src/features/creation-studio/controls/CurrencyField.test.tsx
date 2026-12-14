import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { CurrencyField } from './CurrencyField';
import type { FinancialScale } from '../types';

const DERIVED_SCALE: FinancialScale = {
  snapPoints: [0, 1000, 5000, 10000],
  max: 10000,
  derived: true,
};

const DEFAULT_SCALE: FinancialScale = {
  snapPoints: [0, 1000, 5000, 10000, 25000, 50000, 100000],
  max: 100000,
  derived: false,
};

function Harness({ scale = DERIVED_SCALE }: { scale?: FinancialScale }) {
  const [value, setValue] = React.useState<number | null>(null);
  return (
    <>
      <CurrencyField value={value} onChange={setValue} scale={scale} label="Budget" id="budget" />
      <output data-testid="value">{String(value)}</output>
    </>
  );
}

describe('CurrencyField', () => {
  it('parses a locale-formatted amount and keeps the slider in sync', () => {
    render(<Harness />);
    const textbox = screen.getByRole('textbox', { name: 'Budget' });
    fireEvent.focus(textbox);
    fireEvent.change(textbox, { target: { value: '$12,500' } });
    expect(screen.getByTestId('value')).toHaveTextContent('12500');
    // The slider is continuous over real dollars now, so aria-valuenow is the
    // amount, not a snap index. 12500 is above the scale max, so it pins there
    // while the typed value survives untouched.
    const slider = screen.getByRole('slider');
    expect(slider).toHaveAttribute('aria-valuenow', '10000');
  });

  it('keeps a typed value above the slider max instead of clamping it', () => {
    render(<Harness />);
    const textbox = screen.getByRole('textbox', { name: 'Budget' });
    fireEvent.focus(textbox);
    fireEvent.change(textbox, { target: { value: '50000' } });
    fireEvent.blur(textbox);
    expect(screen.getByTestId('value')).toHaveTextContent('50000');
    expect(screen.getByTestId('currency-current-value')).toHaveTextContent('$50,000');
  });

  it('steps by a real amount on arrow keys and updates aria-valuetext', () => {
    render(<Harness />);
    const slider = screen.getByRole('slider');
    expect(slider).toHaveAttribute('aria-valuetext', '$0');
    // One step, not one snap point: the step is derived from the org's scale.
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(screen.getByTestId('value')).toHaveTextContent('10');
    expect(slider).toHaveAttribute('aria-valuetext', '$10');
    fireEvent.keyDown(slider, { key: 'End' });
    expect(screen.getByTestId('value')).toHaveTextContent('10000');
    expect(slider).toHaveAttribute('aria-valuetext', '$10,000');
  });

  it('lands on an amount between the snap points, which it could not before', () => {
    render(<Harness />);
    const slider = screen.getByRole('slider');
    // The whole point of going continuous: $4,500 was unreachable by dragging
    // when the slider indexed into a dozen fixed values.
    fireEvent.change(slider, { target: { value: '4500' } });
    expect(screen.getByTestId('value')).toHaveTextContent('4500');
    expect(slider).toHaveAttribute('aria-valuetext', '$4,500');
  });

  it('maps an emptied field to null', () => {
    render(<Harness />);
    const textbox = screen.getByRole('textbox', { name: 'Budget' });
    fireEvent.focus(textbox);
    fireEvent.change(textbox, { target: { value: '5000' } });
    expect(screen.getByTestId('value')).toHaveTextContent('5000');
    fireEvent.change(textbox, { target: { value: '' } });
    expect(screen.getByTestId('value')).toHaveTextContent('null');
  });

  it('shows the honest default-scale label only when the scale is not derived', () => {
    const { rerender } = render(<Harness scale={DEFAULT_SCALE} />);
    expect(screen.getByTestId('currency-default-scale-note')).toBeInTheDocument();
    rerender(<Harness scale={DERIVED_SCALE} />);
    expect(screen.queryByTestId('currency-default-scale-note')).not.toBeInTheDocument();
  });
});
