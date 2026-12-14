import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PhilSettingsAgentAccessSwitch } from '../PhilSettingsAgentAccessSwitch';

const getAgentAccess = vi.hoisted(() => vi.fn());
const setAgentAccess = vi.hoisted(() => vi.fn());
const confirm = vi.hoisted(() => vi.fn());

vi.mock('@api', () => ({ intelligenceApi: { getAgentAccess, setAgentAccess } }));
vi.mock('@components/ui/ConfirmDialog', () => ({ useConfirmDialog: () => confirm }));

const state = (enabled: boolean) => ({
  data: { enabled, updatedAt: '2026-10-06T00:00:00Z', updatedBy: 'admin-1' },
  error: null,
});

describe('PhilSettingsAgentAccessSwitch', () => {
  beforeEach(() => {
    getAgentAccess.mockReset().mockResolvedValue({
      data: { enabled: false, updatedAt: null, updatedBy: null },
      error: null,
    });
    setAgentAccess.mockReset().mockResolvedValue(state(true));
    confirm.mockReset().mockResolvedValue(true);
  });

  it('starts off, and turns on only after the admin confirms', async () => {
    render(<PhilSettingsAgentAccessSwitch nonprofitId="org-1" />);
    expect(await screen.findByText('Off. No agent can connect, even with a key.')).toBeVisible();
    const toggle = screen.getByRole('checkbox', { name: /Allow outside agents/ });
    expect(toggle).not.toBeChecked();
    expect(getAgentAccess).toHaveBeenCalledWith('org-1');

    fireEvent.click(toggle);
    await waitFor(() =>
      expect(setAgentAccess).toHaveBeenCalledWith({ nonprofitId: 'org-1', enabled: true }),
    );
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText('On. Agents with a key from this organization can connect.'),
    ).toBeVisible();
    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  it('leaves the switch off when the admin declines', async () => {
    confirm.mockResolvedValue(false);
    render(<PhilSettingsAgentAccessSwitch nonprofitId="org-1" />);
    fireEvent.click(await screen.findByRole('checkbox'));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(setAgentAccess).not.toHaveBeenCalled();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });

  it('turns off without a confirmation', async () => {
    getAgentAccess.mockResolvedValue(state(true));
    setAgentAccess.mockResolvedValue(state(false));
    render(<PhilSettingsAgentAccessSwitch nonprofitId="org-1" />);
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked());
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() =>
      expect(setAgentAccess).toHaveBeenCalledWith({ nonprofitId: 'org-1', enabled: false }),
    );
    expect(confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByRole('checkbox')).not.toBeChecked());
  });

  it('never shows a guess when the setting cannot be read, and retries', async () => {
    getAgentAccess
      .mockResolvedValueOnce({ data: null, error: new Error('Could not verify workspace access.') })
      .mockResolvedValue(state(true));
    render(<PhilSettingsAgentAccessSwitch nonprofitId="org-1" />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not verify workspace access.',
    );
    expect(screen.getByRole('checkbox')).toBeDisabled();
    expect(screen.queryByText(/^Off\./)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeChecked());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('keeps the saved value and says so when a change is refused', async () => {
    setAgentAccess.mockResolvedValue({
      data: null,
      error: new Error('Your role does not allow this Phil operator action.'),
    });
    render(<PhilSettingsAgentAccessSwitch nonprofitId="org-1" />);
    fireEvent.click(await screen.findByRole('checkbox'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your role does not allow');
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByRole('checkbox')).toBeEnabled();
  });
});
