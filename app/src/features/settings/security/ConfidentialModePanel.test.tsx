import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchConfidentialMock = vi.hoisted(() => vi.fn());
const setConfidentialMock = vi.hoisted(() => vi.fn());
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));

vi.mock('@api', () => ({
  fetchNonprofitConfidentialMode: (...args: unknown[]) => fetchConfidentialMock(...args),
  setNonprofitConfidentialMode: (...args: unknown[]) => setConfidentialMock(...args),
}));

vi.mock('@components/ui/Toast', () => ({
  useToast: () => toastMock,
}));

import { ConfidentialModePanel } from './ConfidentialModePanel';

describe('ConfidentialModePanel', () => {
  beforeEach(() => {
    fetchConfidentialMock.mockReset();
    setConfidentialMock.mockReset();
    toastMock.success.mockReset();
    toastMock.error.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('shows loading state while Confidential Mode is fetched', () => {
    fetchConfidentialMock.mockReturnValue(new Promise(() => {}));
    render(<ConfidentialModePanel nonprofitId="org-1" canManage />);

    expect(screen.getByText(/Loading Confidential Mode status/i)).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Confidential and HIPAA Mode' })).toBeDisabled();
  });

  it('renders role="alert" and retry control when initial load fails', async () => {
    fetchConfidentialMock.mockRejectedValueOnce(new Error('network error'));
    render(<ConfidentialModePanel nonprofitId="org-1" canManage />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load Confidential Mode status right now.',
    );
    expect(screen.getByRole('switch', { name: 'Confidential and HIPAA Mode' })).toBeDisabled();

    fetchConfidentialMock.mockResolvedValueOnce(false);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.getByText('Standard mode')).toBeInTheDocument();
  });

  it('lets organization leadership review confirmation and lock Confidential Mode on', async () => {
    fetchConfidentialMock.mockResolvedValueOnce(false);
    setConfidentialMock.mockResolvedValueOnce({
      nonprofitId: 'org-1',
      enabled: true,
      previousEnabled: false,
    });

    render(<ConfidentialModePanel nonprofitId="org-1" canManage />);

    const toggle = await screen.findByRole('switch', { name: 'Confidential and HIPAA Mode' });
    await waitFor(() => expect(toggle).not.toBeDisabled());
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(/AWS boundary/i)).toBeInTheDocument();
    expect(screen.getByText(/zero-PHI workspace pointers/i)).toBeInTheDocument();
    expect(
      screen.getByText(/compromised session cannot silently remove protections/i),
    ).toBeInTheDocument();

    fireEvent.click(toggle);
    expect(screen.getByText(/Confirm enabling Confidential & HIPAA Mode/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enable Confidential Mode' }));
    await waitFor(() => expect(setConfidentialMock).toHaveBeenCalledWith('org-1', true));

    expect(screen.getByText('Active (locked)')).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(toggle).toBeDisabled();
    expect(toastMock.success).toHaveBeenCalled();
  });

  it('keeps active Confidential Mode locked for non-platform-admins and surfaces write alerts', async () => {
    fetchConfidentialMock.mockResolvedValueOnce(true);
    render(<ConfidentialModePanel nonprofitId="org-1" canManage isPlatformAdmin={false} />);

    expect(await screen.findByText('Active (locked)')).toBeInTheDocument();
    const toggle = screen.getByRole('switch', { name: 'Confidential and HIPAA Mode' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    expect(toggle).toBeDisabled();
    fireEvent.click(toggle);
    expect(setConfidentialMock).not.toHaveBeenCalled();
  });

  it('renders an alert when enabling Confidential Mode fails and keeps the switch off', async () => {
    fetchConfidentialMock.mockResolvedValueOnce(false);
    setConfidentialMock.mockRejectedValueOnce(new Error('42501'));

    render(<ConfidentialModePanel nonprofitId="org-1" canManage />);
    const toggle = await screen.findByRole('switch', { name: 'Confidential and HIPAA Mode' });
    await waitFor(() => expect(toggle).not.toBeDisabled());

    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: 'Enable Confidential Mode' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not enable Confidential Mode right now. Please try again.',
    );
    expect(toggle).toHaveAttribute('aria-checked', 'false');
  });

  it('disables the switch when the viewer is not organization leadership', async () => {
    fetchConfidentialMock.mockResolvedValueOnce(false);
    render(<ConfidentialModePanel nonprofitId="org-1" canManage={false} />);

    await screen.findByText('Standard mode');
    const toggle = screen.getByRole('switch', { name: 'Confidential and HIPAA Mode' });
    expect(toggle).toBeDisabled();
    expect(
      screen.getByText(/Only organization leadership can enable this mode/i),
    ).toBeInTheDocument();
  });
});
