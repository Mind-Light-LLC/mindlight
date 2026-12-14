import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LoginWorkspaceShowcase from './LoginWorkspaceShowcase';

vi.mock('@features/simple-landing', () => ({
  EmbeddedActualWorkspace: ({ stakeholderRole }: { stakeholderRole: string }) => (
    <div data-testid="mock-embedded-workspace">{stakeholderRole}</div>
  ),
  HeroPhoneIMessage: ({ roleKey }: { roleKey: string }) => (
    <div data-testid="mock-hero-phone">{roleKey}</div>
  ),
}));

describe('LoginWorkspaceShowcase', () => {
  it('renders the embedded workspace in default workspace mode', () => {
    render(<LoginWorkspaceShowcase />);
    expect(screen.getByTestId('login-workspace-showcase')).toBeInTheDocument();
    expect(screen.getByTestId('mock-embedded-workspace')).toHaveTextContent('staff');
  });

  it('renders the phone showcase and switches roles in phone mode', () => {
    render(<LoginWorkspaceShowcase mode="phone" />);
    expect(screen.getByTestId('login-phone-showcase')).toBeInTheDocument();
    expect(screen.getByTestId('mock-hero-phone')).toHaveTextContent('donors_volunteers');

    fireEvent.click(screen.getByRole('button', { name: 'Foundations' }));
    expect(screen.getByTestId('mock-hero-phone')).toHaveTextContent('foundations');
  });
});
