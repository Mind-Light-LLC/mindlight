import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import LogoutScreen from './LogoutScreen';

describe('LogoutScreen', () => {
  it('renders the signed-out message and primary navigation actions', async () => {
    render(
      <MemoryRouter>
        <LogoutScreen />
      </MemoryRouter>,
    );

    // The screen clears the session behind a pending state first, then reveals
    // the signed-out content.
    expect(await screen.findByText('You are logged out.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^log in$/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /go home/i })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: /privacy/i })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: /terms of service/i })).toHaveAttribute(
      'href',
      '/terms',
    );
  });
});
