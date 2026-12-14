import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HeroPhoneIMessage } from './HeroPhoneIMessage';

describe('HeroPhoneIMessage', () => {
  it('renders conversational iMessage thread and navigates when a valid 10-digit phone is submitted', () => {
    const onContinueWithPhone = vi.fn();
    render(
      <MemoryRouter>
        <HeroPhoneIMessage
          roleKey="donors_volunteers"
          reducedMotion
          onContinueWithPhone={onContinueWithPhone}
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('inline-wallet-pass')).toBeInTheDocument();
    const input = screen.getByPlaceholderText(/iMessage/i);
    fireEvent.change(input, { target: { value: '4155550199' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);
    expect(onContinueWithPhone).toHaveBeenCalledWith(
      expect.stringContaining('/verify-phone'),
      '+14155550199',
    );
  });
});
