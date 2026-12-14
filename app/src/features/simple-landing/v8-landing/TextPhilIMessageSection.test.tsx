import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeVisitorPhone, TextPhilIMessageSection } from './TextPhilIMessageSection';

function VerifyLocationProbe(): JSX.Element {
  const location = useLocation();
  return <div data-testid="verify-route">{`${location.pathname}${location.search}`}</div>;
}

describe('TextPhilIMessageSection', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('normalizes 10-digit US, 11-digit +1, and international E.164 mobile numbers', () => {
    expect(normalizeVisitorPhone('(415) 555-0192')).toBe('+14155550192');
    expect(normalizeVisitorPhone('1-510-555-0199')).toBe('+15105550199');
    expect(normalizeVisitorPhone('+44 7700 900123')).toBe('+447700900123');
    expect(normalizeVisitorPhone('415-555')).toBeNull();
    expect(normalizeVisitorPhone('   ')).toBeNull();
  });

  it('omits removed header and channel labels, foregrounds role titles, and routes valid mobile numbers to /verify-phone', () => {
    const onContinueWithPhone = vi.fn();
    const { container } = render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <TextPhilIMessageSection reducedMotion onContinueWithPhone={onContinueWithPhone} />
            }
          />
          <Route path="/verify-phone" element={<VerifyLocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByText(/Anyone in your organization can text Phil/i)).toBeNull();
    expect(screen.queryByText(/SMS · Green/i)).toBeNull();
    expect(screen.queryByText('iMessage')).toBeNull();
    expect(container.textContent).not.toMatch(/read-only/i);

    const volunteerBtn = screen.getByRole('button', { name: /Volunteers/i });
    const boardBtn = screen.getByRole('button', { name: /Board members/i });
    expect(volunteerBtn).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('[data-phone-channel="sms"]')).not.toBeNull();

    fireEvent.click(boardBtn);
    expect(boardBtn).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('[data-phone-channel="imessage"]')).not.toBeNull();

    fireEvent.click(boardBtn);
    expect(boardBtn).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('[data-phone-channel="sms"]')).not.toBeNull();

    const input = screen.getByLabelText(/Enter your phone number/i);

    fireEvent.submit(input.closest('form')!);
    expect(screen.getByRole('alert')).toHaveTextContent(/Enter your 10-digit mobile number/i);

    fireEvent.change(input, { target: { value: '415-555' } });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByRole('alert')).toHaveTextContent(/Enter all 10 digits/i);
    expect(input).toHaveValue('415-555');

    fireEvent.change(input, { target: { value: 'Can our pantry lead text receipts?' } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByText(/I would love to text with you on your phone/i)).toBeInTheDocument();

    fireEvent.change(input, { target: { value: '415-555-0192' } });
    fireEvent.submit(input.closest('form')!);
    expect(onContinueWithPhone).toHaveBeenCalledWith(
      '/verify-phone?phone=%2B14155550192',
      '+14155550192',
    );
    expect(screen.getByTestId('verify-route')).toHaveTextContent(
      '/verify-phone?phone=%2B14155550192',
    );
  });

  it('animates multi-turn typing when reducedMotion is false and works without a router wrapper', () => {
    vi.useFakeTimers();
    render(<TextPhilIMessageSection reducedMotion={false} />);

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByLabelText('Phil is typing')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(6200);
    });
    expect(screen.queryByLabelText('Phil is typing')).toBeNull();
  });
});
