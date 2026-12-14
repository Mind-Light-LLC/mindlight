import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import LoginLayout from './LoginLayout';

vi.mock('./LoginWorkspaceShowcase', () => ({
  default: ({ mode }: { mode?: string }) => (
    <div data-testid="mock-showcase" data-mode={mode ?? 'workspace'} />
  ),
}));

describe('LoginLayout', () => {
  it('renders heading, subheading, children, error alert, and showcase mode', () => {
    render(
      <MemoryRouter>
        <LoginLayout
          heading="Text Phil"
          subheading="Enter your mobile number."
          showcaseMode="phone"
          error="Something went wrong"
        >
          <div>Form body</div>
        </LoginLayout>
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Text Phil' })).toBeInTheDocument();
    expect(screen.getByText('Enter your mobile number.')).toBeInTheDocument();
    expect(screen.getByText('Form body')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.getByTestId('mock-showcase')).toHaveAttribute('data-mode', 'phone');
  });
});
