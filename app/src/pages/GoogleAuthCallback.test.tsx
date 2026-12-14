import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import GoogleAuthCallback from './GoogleAuthCallback';

const exchangeGoogleToken = vi.hoisted(() => vi.fn());

vi.mock('@api/domains/googleWorkspace', () => ({
  exchangeGoogleToken: (...args: unknown[]) => exchangeGoogleToken(...args),
  parseGoogleCallback: () => ({ code: 'code-1', state: 'state-1', error: null }),
}));

vi.mock('@lib/googleOAuthOrigins', () => ({
  resolveGoogleOAuthPostMessageTarget: () => 'https://www.mindlight.studio',
}));

describe('GoogleAuthCallback', () => {
  beforeEach(() => {
    exchangeGoogleToken.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the email returned by the token exchange', async () => {
    vi.useFakeTimers();
    exchangeGoogleToken.mockResolvedValue({ email: 'ada@mindlight.studio' });
    const postMessage = vi.fn();
    Object.defineProperty(window, 'opener', { configurable: true, value: { postMessage } });
    vi.spyOn(window, 'close').mockImplementation(() => undefined);

    render(<GoogleAuthCallback />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText('Connected as ada@mindlight.studio')).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1600);
    });
    expect(postMessage).toHaveBeenCalledWith(
      {
        type: 'google-auth-success',
        google_email: 'ada@mindlight.studio',
        email: 'ada@mindlight.studio',
      },
      'https://www.mindlight.studio',
    );
  });
});
