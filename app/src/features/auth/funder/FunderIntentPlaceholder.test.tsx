import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import FunderIntentPlaceholder from './FunderIntentPlaceholder';

// BrandShowcase renders an animated canvas; stub it so the test stays on the content.
vi.mock('../login/BrandShowcase', () => ({ default: () => null }));

describe('FunderIntentPlaceholder', () => {
  const renderIt = () =>
    render(
      <MemoryRouter>
        <FunderIntentPlaceholder />
      </MemoryRouter>,
    );

  it('shows an honest "coming" message rather than a live workspace', () => {
    renderIt();
    expect(screen.getByRole('heading', { name: /funder account is ready/i })).toBeTruthy();
    expect(screen.getByText(/building the funder workspace/i)).toBeTruthy();
    expect(screen.getByText(/not ready yet/i)).toBeTruthy();
  });

  it('offers the directory and exposes no dashboard or donation affordance', () => {
    renderIt();
    const explore = screen.getByRole('link', { name: /explore the directory/i });
    expect(explore.getAttribute('href')).toBe('/map');
    expect(screen.queryByRole('link', { name: /dashboard/i })).toBeNull();
    expect(screen.queryByText(/donation|donate|\$\d/i)).toBeNull();
  });
});
