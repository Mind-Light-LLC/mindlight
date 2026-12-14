import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { PhilAutonomyPanel } from './PhilAutonomyPanel';

const fetchMock = vi.hoisted(() => vi.fn());
const saveMock = vi.hoisted(() => vi.fn());

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    fetchPhilAutonomyLevel: fetchMock,
    savePhilAutonomyLevel: saveMock,
  };
});
// The receipt door (DR-007), mocked at the module boundary so the assertions are
// about which receipt the surface asks for, not how Toast.tsx paints it.
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));

describe('PhilAutonomyPanel', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    saveMock.mockReset();
    toast.success.mockReset();
    toast.error.mockReset();
    fetchMock.mockResolvedValue('ask');
    saveMock.mockResolvedValue('full');
  });

  it('lets leadership persist a workspace-wide level, not a device setting', async () => {
    render(<PhilAutonomyPanel nonprofitId="np-1" canEdit />);

    const full = await screen.findByRole('radio', { name: 'Full autonomy' });
    await waitFor(() => expect(full).toBeEnabled());
    fireEvent.click(full);

    await waitFor(() => expect(saveMock).toHaveBeenCalledWith('np-1', 'full'));
    expect(toast.success).toHaveBeenCalledWith('Phil autonomy updated.');
  });

  it('does not save when the viewer is not leadership', async () => {
    render(<PhilAutonomyPanel nonprofitId="np-1" canEdit={false} />);
    const full = await screen.findByRole('radio', { name: 'Full autonomy' });
    expect(full).toBeDisabled();
    fireEvent.click(full);
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('reverts and reports when the workspace write fails', async () => {
    saveMock.mockRejectedValue(new Error('rls'));
    render(<PhilAutonomyPanel nonprofitId="np-1" canEdit />);

    const full = await screen.findByRole('radio', { name: 'Full autonomy' });
    await waitFor(() => expect(full).toBeEnabled());
    fireEvent.click(full);

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Could not save Phil autonomy. Change reverted.'),
    );
    expect(screen.getByRole('radio', { name: 'Ask me first' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('states that safe still drafts every write', async () => {
    render(<PhilAutonomyPanel nonprofitId="np-1" canEdit />);
    expect(await screen.findByText(/No write auto-runs at this level yet/i)).toBeInTheDocument();
  });
});
