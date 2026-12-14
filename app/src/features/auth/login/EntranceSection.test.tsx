import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ComponentProps, FormEvent } from 'react';
import EntranceSection from './EntranceSection';

const renderEntrance = (overrides: Partial<ComponentProps<typeof EntranceSection>> = {}) => {
  const handleInitialEntry = vi.fn((event: FormEvent) => event.preventDefault());
  render(
    <EntranceSection
      username="person@example.org"
      setUsername={vi.fn()}
      password=""
      setPassword={vi.fn()}
      showPassword={false}
      setShowPassword={vi.fn()}
      loading={false}
      handleInitialEntry={handleInitialEntry}
      passwordless
      primaryCtaLabel="Continue"
      supportingText="Enter your work email and we'll find the right sign-in method."
      showForgotPassword={false}
      {...overrides}
    />,
  );
  return { handleInitialEntry };
};

describe('EntranceSection', () => {
  it('presents one domain-first primary action', () => {
    renderEntrance();
    expect(screen.getByLabelText('Work email address')).toHaveAttribute('type', 'email');
    expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('confirms the resolved provider without adding another button', () => {
    renderEntrance({
      primaryCtaLabel: 'Continue with Microsoft',
      supportingText: 'Microsoft manages sign-in for this email.',
      identityResolved: true,
    });
    expect(screen.getByText('Microsoft manages sign-in for this email.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with Microsoft' })).toBeEnabled();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('submits through the same action after provider resolution', () => {
    const { handleInitialEntry } = renderEntrance({
      primaryCtaLabel: 'Continue with Google Workspace',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google Workspace' }));
    expect(handleInitialEntry).toHaveBeenCalledOnce();
  });
});
