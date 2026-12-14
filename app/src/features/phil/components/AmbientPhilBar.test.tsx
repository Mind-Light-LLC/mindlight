import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AmbientPhilBar } from './AmbientPhilBar';

describe('AmbientPhilBar', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the Ask Phil command input and a send control', () => {
    render(<AmbientPhilBar />);
    expect(screen.getByPlaceholderText('Ask Phil...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send to phil/i })).toBeInTheDocument();
  });

  it('dispatches open-phil with the typed prompt on submit, then clears the input', () => {
    const received: Array<Record<string, unknown>> = [];
    const handler = (event: Event) => {
      received.push((event as CustomEvent<Record<string, unknown>>).detail);
    };
    window.addEventListener('open-phil', handler);

    render(<AmbientPhilBar />);
    const input = screen.getByPlaceholderText('Ask Phil...') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'how is our runway looking?' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);

    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({
      prompt: 'how is our runway looking?',
      submitImmediately: true,
    });
    expect(input.value).toBe('');

    window.removeEventListener('open-phil', handler);
  });

  it('does not dispatch on an empty or whitespace-only submit', () => {
    const handler = vi.fn();
    window.addEventListener('open-phil', handler);

    render(<AmbientPhilBar />);
    const input = screen.getByPlaceholderText('Ask Phil...') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.submit(input.closest('form') as HTMLFormElement);

    expect(handler).not.toHaveBeenCalled();

    window.removeEventListener('open-phil', handler);
  });

  it('disables the send control until there is non-whitespace input', () => {
    render(<AmbientPhilBar />);
    const button = screen.getByRole('button', { name: /send to phil/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    fireEvent.change(screen.getByPlaceholderText('Ask Phil...'), {
      target: { value: 'hello' },
    });
    expect(button.disabled).toBe(false);
  });
});
