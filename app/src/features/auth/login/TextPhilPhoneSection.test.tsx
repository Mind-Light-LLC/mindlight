import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TextPhilPhoneSection } from './TextPhilPhoneSection';

describe('TextPhilPhoneSection', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('validates phone number, advances through 6-digit verification, and confirms Phil text', () => {
    vi.useFakeTimers();
    const onSwitchToEmail = vi.fn();
    render(<TextPhilPhoneSection onSwitchToEmail={onSwitchToEmail} />);

    const input = screen.getByLabelText(/Mobile phone number/i);
    fireEvent.change(input, { target: { value: '5552345678' } });
    expect(input).toHaveValue('(555) 234-5678');

    fireEvent.click(screen.getByRole('button', { name: /Text Phil/i }));
    expect(screen.getByTestId('text-phil-loading')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(950);
    });
    expect(screen.getByTestId('text-phil-verify-step')).toBeInTheDocument();

    const firstDigit = screen.getByLabelText('Verification digit 1');
    fireEvent.change(firstDigit, { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /Verify & text Phil/i }));

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('text-phil-sent')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open web workspace/i }));
    expect(onSwitchToEmail).toHaveBeenCalledTimes(1);
  });
});
