/**
 * The slider is the coarse input and the number box is the precise one. These
 * pin the two places that pairing usually goes wrong: a typed value getting
 * clamped by the track, and an uncapped state being indistinguishable from zero.
 */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SliderField } from './SliderField';

const setup = (over: Partial<React.ComponentProps<typeof SliderField>> = {}) => {
  const onChange = vi.fn();
  render(<SliderField label="Ticket price" value="150" max={500} onChange={onChange} {...over} />);
  return { onChange };
};

describe('SliderField', () => {
  it('moves one unit at a time, so a drag reads as smooth', () => {
    setup();
    expect(screen.getByRole('slider')).toHaveAttribute('step', '1');
  });

  it('reports the dragged value', () => {
    const { onChange } = setup();
    fireEvent.change(screen.getByRole('slider'), { target: { value: '275' } });
    expect(onChange).toHaveBeenCalledWith('275');
  });

  it('lets the box say a number the track cannot reach', () => {
    // A table of ten is thousands. Clamping to the track would silently rewrite
    // what somebody typed, so the track extends to meet the value instead.
    setup({ value: '2500', max: 500 });
    expect(screen.getByRole('slider')).toHaveAttribute('max', '2500');
  });

  it('keeps the track ceiling when the value is inside it', () => {
    setup({ value: '150', max: 500 });
    expect(screen.getByRole('slider')).toHaveAttribute('max', '500');
  });

  it('the slider and the box edit the same value', () => {
    const { onChange } = setup();
    fireEvent.change(screen.getByLabelText(/exact value/i), { target: { value: '80' } });
    expect(onChange).toHaveBeenCalledWith('80');
  });

  it('says what an uncapped control means instead of showing a number', () => {
    // "No limit" and "0" are opposite answers; a bare 0 would read as a room
    // that admits nobody.
    setup({ value: '', disabled: true, disabledText: 'No limit' });
    expect(screen.getByText('No limit')).toBeInTheDocument();
    expect(screen.getByRole('slider')).toBeDisabled();
    expect(screen.queryByLabelText(/exact value/i)).not.toBeInTheDocument();
  });

  it('carries an accessible name on both inputs', () => {
    setup();
    expect(screen.getByRole('slider')).toHaveAccessibleName('Ticket price');
    expect(screen.getByLabelText('Ticket price, exact value')).toBeInTheDocument();
  });
});
