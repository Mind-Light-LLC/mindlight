import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PHIL_NOTIFY_PREFS_DEFAULTS } from '@api';
import { PhilNotifyPrefsSection } from './PhilNotifyPrefsSection';
import type { PhilNotifyPrefsState } from './usePhilNotifyPrefs';

function makeState(over: Partial<PhilNotifyPrefsState> = {}): PhilNotifyPrefsState {
  return {
    prefs: { ...PHIL_NOTIFY_PREFS_DEFAULTS },
    loading: false,
    loadError: false,
    saving: false,
    saveError: null,
    save: vi.fn().mockResolvedValue(true),
    ...over,
  };
}

describe('PhilNotifyPrefsSection', () => {
  it('renders channels, quiet window, timezone, and daily cap and submits changes', async () => {
    const save = vi.fn().mockResolvedValue(true);
    render(<PhilNotifyPrefsSection state={makeState({ save })} />);

    expect(screen.getByText(/Quiet from 22:00 to 08:00/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('checkbox', { name: /Text message \(SMS\)/i }));
    fireEvent.click(screen.getByRole('checkbox', { name: /^Email/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Quiet start' }));
    fireEvent.click(screen.getByRole('button', { name: '9 PM' }));
    fireEvent.click(screen.getByRole('button', { name: 'Quiet end' }));
    fireEvent.click(screen.getByRole('button', { name: '6 PM' }));
    fireEvent.change(screen.getByLabelText(/Maximum texts and emails per day/i), {
      target: { value: '5' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Save preferences/i }));

    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({
        inboxEnabled: true,
        smsEnabled: true,
        emailEnabled: true,
        quietStartMinute: 21 * 60,
        quietEndMinute: 18 * 60,
        timezone: 'America/Los_Angeles',
        dailyCap: 5,
      });
    });
    expect(screen.getByRole('status')).toHaveTextContent('Delivery preferences saved.');
  });

  it('surfaces load and save errors with role="alert"', () => {
    const { rerender } = render(
      <PhilNotifyPrefsSection state={makeState({ prefs: null, loadError: true })} />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be loaded/i);

    rerender(
      <PhilNotifyPrefsSection
        state={makeState({
          saveError: 'The daily delivery cap must be a whole number from 0 to 20.',
        })}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(/0 to 20/);
  });
});
