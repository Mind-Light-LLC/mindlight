import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TYPE_STEP_MS } from '../lib/useTypewriter';
import ThankYouVoice from './ThankYouVoice';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('ThankYouVoice preview', () => {
  it('waits for the local draft and explicitly confirms that approval sends nothing', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false })),
    );
    vi.useFakeTimers();
    render(<ThankYouVoice />);
    expect(screen.getByRole('button', { name: 'Preview approval' })).toBeDisabled();
    act(() => void vi.advanceTimersByTime(TYPE_STEP_MS * 300));
    fireEvent.click(screen.getByRole('button', { name: 'Preview approval' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'No email was sent and no donor record was changed.',
    );
    expect(screen.queryByText('Sent')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try another' }));
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: 'Preview approval' })).toBeDisabled();
  });
});
