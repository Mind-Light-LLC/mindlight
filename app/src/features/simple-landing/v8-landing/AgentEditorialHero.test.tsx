import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AgentEditorialHero } from './AgentEditorialHero';

vi.mock('./EmbeddedActualWorkspace', () => ({
  EmbeddedActualWorkspace: ({ stakeholderRole }: { stakeholderRole: string }) => (
    <div data-testid="mock-workspace">{stakeholderRole}</div>
  ),
}));

describe('AgentEditorialHero', () => {
  it('renders headline, Get started and Text Phil CTAs, and switches roles', () => {
    const onSelectRole = vi.fn();
    const onGetStarted = vi.fn();

    render(
      <MemoryRouter>
        <AgentEditorialHero
          activeRole="staff"
          activeServiceTitle="Program Management"
          reducedMotion
          onSelectRole={onSelectRole}
          onGetStarted={onGetStarted}
        />
      </MemoryRouter>,
    );

    expect(screen.getByTestId('agent-editorial-hero')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Text Phil/i })).toHaveAttribute(
      'href',
      '/login?mode=text-phil',
    );

    fireEvent.click(screen.getByRole('button', { name: /Get started/i }));
    expect(onGetStarted).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Foundations/i }));
    expect(onSelectRole).toHaveBeenCalledWith('foundations');
  });
});
