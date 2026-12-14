import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PhilGuardrailsState } from '@api/domains/intelligence/intelligenceApiTypes';
import { PhilGuardrailsCard, type PhilGuardrailsPanel } from './PhilGuardrailsCard';

const baseState = (over: Partial<PhilGuardrailsState> = {}): PhilGuardrailsState => ({
  paused: false,
  pauseReason: null,
  pausedBy: null,
  pausedAt: null,
  autoEnabled: false,
  autoMaxAmountCents: 0,
  allowExternalSendAuto: false,
  updatedAt: null,
  ...over,
});

const panel = (over: Partial<PhilGuardrailsPanel> = {}): PhilGuardrailsPanel => ({
  loading: false,
  error: false,
  canEdit: true,
  saving: false,
  saveError: null,
  state: baseState(),
  retry: vi.fn(),
  save: vi.fn().mockResolvedValue(true),
  ...over,
});

describe('PhilGuardrailsCard', () => {
  it('renders loading and error states cleanly and retries on failure', () => {
    const retry = vi.fn();
    const { unmount } = render(<PhilGuardrailsCard guardrails={panel({ loading: true })} />);
    expect(screen.getByLabelText('Loading Phil guardrails')).toBeTruthy();
    unmount();

    render(<PhilGuardrailsCard guardrails={panel({ error: true, state: null, retry })} />);
    const card = screen.getByTestId('phil-guardrails');
    expect(within(card).getByText("Phil's guardrails did not load.")).toBeTruthy();
    fireEvent.click(within(card).getByRole('button'));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('shows a read-only posture badge and zero switches to non-leadership seats', () => {
    render(
      <PhilGuardrailsCard
        guardrails={panel({
          canEdit: false,
          state: baseState({
            paused: true,
            pauseReason: 'Year-end reconciliation',
            autoEnabled: true,
            autoMaxAmountCents: 25_000,
          }),
        })}
      />,
    );
    expect(screen.getByTestId('phil-guardrails-posture').textContent).toBe('Phil paused');
    const readonly = screen.getByTestId('phil-guardrails-readonly');
    expect(readonly.textContent).toContain('Reason: Year-end reconciliation');
    expect(readonly.textContent).toContain('Enabled up to $250 per action');
    expect(within(readonly).queryByRole('switch')).toBeNull();
    expect(within(readonly).queryByRole('textbox')).toBeNull();
  });

  it('lets leadership toggle Pause Phil with reason, Auto ceiling, and External-send guardrails', () => {
    const save = vi.fn().mockResolvedValue(true);
    render(<PhilGuardrailsCard guardrails={panel({ save })} />);

    const reasonInput = screen.getByLabelText('Pause reason');
    fireEvent.change(reasonInput, { target: { value: '  Board review window  ' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Pause Phil' }));
    expect(save).toHaveBeenCalledWith({
      paused: true,
      pauseReason: 'Board review window',
    });

    const ceilingInput = screen.getByLabelText('Auto execution ceiling (USD)');
    fireEvent.change(ceilingInput, { target: { value: '350' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save ceiling' }));
    expect(save).toHaveBeenCalledWith({ autoMaxAmountCents: 35_000 });

    fireEvent.click(screen.getByRole('switch', { name: 'Allow autonomous execution' }));
    expect(save).toHaveBeenCalledWith({ autoEnabled: true });

    fireEvent.click(screen.getByRole('switch', { name: 'Allow autonomous external sends' }));
    expect(save).toHaveBeenCalledWith({ allowExternalSendAuto: true });
  });

  it('surfaces inline role="alert" on save errors or invalid ceilings without faking state', () => {
    const save = vi.fn().mockResolvedValue(false);
    render(
      <PhilGuardrailsCard
        guardrails={panel({
          save,
          saveError: 'Your role does not allow this Phil operator action.',
          state: baseState({ paused: false }),
        })}
      />,
    );

    expect(screen.getByRole('switch', { name: 'Pause Phil' }).getAttribute('aria-checked')).toBe(
      'false',
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'Your role does not allow this Phil operator action.',
    );

    const ceilingInput = screen.getByLabelText('Auto execution ceiling (USD)');
    fireEvent.change(ceilingInput, { target: { value: '-10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save ceiling' }));
    expect(save).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toContain(
      'Enter a whole dollar ceiling between $0 and $1,000,000.',
    );
  });
});
