import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import BillingAuthRequired from './BillingAuthRequired';

describe('BillingAuthRequired', () => {
  it('renders sign-in prompt, navigates to /login on primary button click, and links home', async () => {
    const navigate = vi.fn();
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <BillingAuthRequired navigate={navigate} />
      </MemoryRouter>,
    );

    expect(screen.getByText('Please sign in to view My Billing')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /organization sign in/i }));
    expect(navigate).toHaveBeenCalledWith('/login');

    const homeLink = screen.getByRole('link', { name: /return home/i });
    expect(homeLink).toHaveAttribute('href', '/');
  });
});
