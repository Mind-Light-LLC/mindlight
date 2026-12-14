import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PhilTrainingConsentPanel } from './PhilTrainingConsentPanel';

const saveMock = vi.hoisted(() => vi.fn());
const flags = vi.hoisted(() => ({
  enabled: false,
  loading: false,
  error: false,
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('@api', () => ({
  savePhilTrainingConsent: saveMock,
}));
vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlags: () => ({
    isEnabled: (key: string) => key === 'phil.training_consent' && flags.enabled,
    loading: flags.loading,
    error: flags.error,
    flags: {},
  }),
}));
vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn(async () => undefined) }),
}));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));

describe('PhilTrainingConsentPanel', () => {
  beforeEach(() => {
    saveMock.mockReset();
    toast.success.mockReset();
    toast.error.mockReset();
    flags.enabled = false;
    flags.loading = false;
    flags.error = false;
    saveMock.mockResolvedValue({ enabled: true, preferencesDeleted: 0 });
  });

  it('stays off and tells leadership what turning it on and off does', () => {
    render(<PhilTrainingConsentPanel nonprofitId="np-1" canEdit />);
    expect(screen.getByRole('switch', { name: 'Phil training consent' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByText(/deletes the preference rows already collected/i)).toBeInTheDocument();
    expect(screen.getByText(/Email addresses, phone numbers/i)).toBeInTheDocument();
  });

  it('lets leadership turn consent on', async () => {
    render(<PhilTrainingConsentPanel nonprofitId="np-1" canEdit />);
    fireEvent.click(screen.getByRole('switch', { name: 'Phil training consent' }));
    await waitFor(() => expect(saveMock).toHaveBeenCalledWith('np-1', true));
    expect(toast.success).toHaveBeenCalled();
  });

  it('does not save when the viewer is not leadership', () => {
    render(<PhilTrainingConsentPanel nonprofitId="np-1" canEdit={false} />);
    const control = screen.getByRole('switch', { name: 'Phil training consent' });
    expect(control).toBeDisabled();
    fireEvent.click(control);
    expect(saveMock).not.toHaveBeenCalled();
    expect(screen.getByText(/Only leadership can change this/i)).toBeInTheDocument();
  });

  it('does not save while the flag is still loading', () => {
    flags.loading = true;
    render(<PhilTrainingConsentPanel nonprofitId="np-1" canEdit />);
    const control = screen.getByRole('switch', { name: 'Phil training consent' });
    expect(control).toBeDisabled();
    fireEvent.click(control);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('leaves the switch unchanged when the write fails', async () => {
    saveMock.mockRejectedValue(new Error('42501'));
    render(<PhilTrainingConsentPanel nonprofitId="np-1" canEdit />);
    fireEvent.click(screen.getByRole('switch', { name: 'Phil training consent' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Could not save training consent. The switch was not changed.',
      ),
    );
    expect(screen.getByRole('switch', { name: 'Phil training consent' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });
});
