import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ResetPassword from './ResetPassword';

vi.mock('react-router', () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock('@api/domains/auth', () => ({
  isAuthConfigured: () => true,
  getSessionAuth: vi.fn(),
  updateUserAuth: vi.fn(),
}));

import { getSessionAuth } from '@api/domains/auth';

describe('ResetPassword', () => {
  beforeEach(() => {
    vi.mocked(getSessionAuth).mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
      error: null,
    } as Awaited<ReturnType<typeof getSessionAuth>>);
  });

  it('asks for a new password in plain language', async () => {
    render(<ResetPassword />);
    expect(await screen.findByRole('heading', { name: 'Reset your password' })).toBeInTheDocument();
    expect(
      screen.getByText('Choose a new password for your Mind Light account.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/operator identity/i)).toBeNull();
    expect(screen.queryByText(/Reconfigure Credentials/i)).toBeNull();
  });

  it('shows a plain waiting line while the reset link is checked', () => {
    vi.mocked(getSessionAuth).mockReturnValue(new Promise(() => undefined));
    render(<ResetPassword />);
    expect(screen.getByText('Checking your reset link...')).toBeInTheDocument();
  });
});
