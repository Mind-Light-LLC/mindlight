import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { LandingEcosystemBento } from './LandingEcosystemBento';

describe('LandingEcosystemBento', () => {
  it('renders the 3 solution boards and toggles the inline stack comparison', () => {
    render(
      <MemoryRouter>
        <LandingEcosystemBento />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { level: 2, name: 'One Platform for Public Benefit' }),
    ).toBeInTheDocument();
    expect(screen.getByText('For Nonprofits')).toBeInTheDocument();
    expect(screen.getByText('For Funders')).toBeInTheDocument();
    expect(screen.getByText('For Communities')).toBeInTheDocument();
    expect(screen.getByText('Connect to the tools you love.')).toBeInTheDocument();

    expect(screen.queryByTestId('integrations-comparison-panel')).toBeNull();

    fireEvent.click(screen.getByTestId('integrations-hub-trigger'));
    expect(screen.getByTestId('integrations-comparison-panel')).toBeInTheDocument();
    expect(screen.getByText('Fundraising & CRM')).toBeInTheDocument();
    expect(screen.getByText('Saturday meal routes')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('integrations-hub-trigger'));
    expect(screen.queryByTestId('integrations-comparison-panel')).toBeNull();
  });
});
