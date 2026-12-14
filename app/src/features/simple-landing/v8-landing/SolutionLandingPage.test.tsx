import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { SolutionLandingPage } from './SolutionLandingPage';

vi.mock('@contexts/CalendlyContext', () => ({
  useCalendly: () => ({ openCalendly: vi.fn(), prefetchCalendly: vi.fn() }),
}));

vi.mock('./EmbeddedActualWorkspace', () => ({
  EmbeddedActualWorkspace: ({ stakeholderRole }: { stakeholderRole: string }) => (
    <div data-testid="mock-solution-workspace">{stakeholderRole}</div>
  ),
}));

describe('SolutionLandingPage', () => {
  it('renders the nonprofits, funders, and communities solution pages', () => {
    const { rerender } = render(
      <MemoryRouter>
        <SolutionLandingPage slug="nonprofits" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('solution-page-nonprofits')).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <SolutionLandingPage slug="funders" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('solution-page-funders')).toHaveAttribute('data-audience', 'funders');
    expect(
      screen.getByRole('heading', { name: /Verified grantee clarity without reporting fatigue/i }),
    ).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <SolutionLandingPage slug="communities" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('solution-page-communities')).toHaveAttribute(
      'data-audience',
      'communities',
    );
    expect(screen.getByRole('heading', { name: /Just text Phil/i })).toBeInTheDocument();
  });
});
