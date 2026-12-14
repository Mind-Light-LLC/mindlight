import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import OnboardingStepHeader, {
  OnboardingFooter,
  getOnboardingStepCopy,
} from './OnboardingStepHeader';

describe('OnboardingStepHeader', () => {
  it('returns step-specific titles and subtitles from getOnboardingStepCopy', () => {
    expect(
      getOnboardingStepCopy({
        currentStep: 'role',
        roleLabel: 'Nonprofit',
        showingExistingHubOnly: false,
      }).title,
    ).toBe('Welcome to Mind Light');

    expect(
      getOnboardingStepCopy({
        currentStep: 'signin',
        roleLabel: 'Foundation & Grantmaker',
        showingExistingHubOnly: false,
      }).title,
    ).toBe('Sign in as Foundation & Grantmaker');

    expect(
      getOnboardingStepCopy({
        currentStep: 'workspace',
        roleLabel: 'Nonprofit',
        showingExistingHubOnly: true,
      }).title,
    ).toBe('Choose your workspace');

    expect(
      getOnboardingStepCopy({
        currentStep: 'workspace',
        roleLabel: 'Nonprofit',
        showingExistingHubOnly: false,
      }).title,
    ).toBe('Connect your workspace');
  });

  it('marks completed, active, and upcoming steps and lets users jump back to completed steps', () => {
    const onSelectStep = vi.fn();
    render(
      <MemoryRouter>
        <OnboardingStepHeader currentStep="signin" onSelectStep={onSelectStep} />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('onboarding-step-role')).toHaveAttribute('data-step-state', 'done');
    expect(screen.getByTestId('onboarding-step-signin')).toHaveAttribute(
      'data-step-state',
      'active',
    );
    expect(screen.getByTestId('onboarding-step-workspace')).toHaveAttribute(
      'data-step-state',
      'upcoming',
    );
    expect(screen.getByText('Already have an account? Sign in')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Your role' }));
    expect(onSelectStep).toHaveBeenCalledWith('role');
  });

  it('displays signed-in email, switch-account action, signing-out state, and footer links', () => {
    const onSignOut = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <OnboardingStepHeader
          currentStep="workspace"
          signedInEmail="elena@oaklandharvest.org"
          onSignOut={onSignOut}
        />
        <OnboardingFooter />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('onboarding-signed-in-email')).toHaveTextContent(
      'elena@oaklandharvest.org',
    );
    fireEvent.click(screen.getByTestId('onboarding-sign-out-btn'));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('onboarding-footer')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Terms' })).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <OnboardingStepHeader
          currentStep="workspace"
          signedInEmail="elena@oaklandharvest.org"
          onSignOut={onSignOut}
          signingOut
        />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('onboarding-sign-out-btn')).toBeDisabled();
    expect(screen.getByTestId('onboarding-sign-out-btn')).toHaveTextContent('Signing out...');
  });
});
