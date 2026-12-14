import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

const toggleSpy = vi.fn();
const provisionSpy = vi.fn((e: React.FormEvent) => e.preventDefault());

vi.mock('./useFastStakeholderOnboarding', async () => {
  const { getStakeholderRoleDoorOption } = await import('./accountTypeDoor');
  return {
    useFastStakeholderOnboarding: ({ door }: { door: 'board' | 'foundation' | 'donor' }) => ({
      option: getStakeholderRoleDoorOption(door),
      participation: { donor: true, volunteer: false },
      toggleParticipation: toggleSpy,
      displayName: '',
      setDisplayName: vi.fn(),
      annualPoolDollars: '',
      setAnnualPoolDollars: vi.fn(),
      inviteToken: 'tok-123',
      setInviteToken: vi.fn(),
      busy: false,
      errorMessage: null,
      handleProvision: provisionSpy,
    }),
  };
});

import FastStakeholderOnboardingStep from './FastStakeholderOnboardingStep';

const renderDoor = (door: 'donor' | 'foundation', initialInviteToken: string | null = null) =>
  render(
    <MemoryRouter>
      <FastStakeholderOnboardingStep
        door={door}
        userId="user-1"
        initialInviteToken={initialInviteToken}
        initialParticipation={null}
        onProvisioned={vi.fn()}
      />
    </MemoryRouter>,
  );

describe('FastStakeholderOnboardingStep', () => {
  it('shows the invite badge and submits the provision form', () => {
    renderDoor('foundation', 'tok-123');

    expect(screen.getByTestId('invite-link-detected-badge')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('stakeholder-provision-submit-btn'));
    expect(provisionSpy).toHaveBeenCalledTimes(1);
  });

  it('does not show sign-in controls, because the person is already signed in', () => {
    renderDoor('foundation');

    expect(screen.queryByTestId('stakeholder-google-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stakeholder-send-otp-btn')).not.toBeInTheDocument();
  });

  it('lets a donor choose to give, volunteer, or both', () => {
    renderDoor('donor');

    expect(screen.getByTestId('stakeholder-participation-donor')).toBeChecked();
    expect(screen.getByTestId('stakeholder-participation-volunteer')).not.toBeChecked();
    fireEvent.click(screen.getByTestId('stakeholder-participation-volunteer'));
    expect(toggleSpy).toHaveBeenCalledWith('volunteer');
  });

  it('does not ask other doors how they take part', () => {
    renderDoor('foundation');

    expect(screen.queryByTestId('donor-participation')).not.toBeInTheDocument();
  });
});
