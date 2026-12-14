import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const requestErasure = vi.fn();
const signOut = vi.fn().mockResolvedValue({ error: null });

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { email: 'ed@mindlight.studio' }, signOut }),
}));

vi.mock('@api', () => ({
  accountErasureApi: { requestErasure: (...args: unknown[]) => requestErasure(...args) },
}));

import DeleteAccountSection from './DeleteAccountSection';

describe('DeleteAccountSection', () => {
  afterEach(() => {
    cleanup();
    requestErasure.mockReset();
    signOut.mockReset();
  });

  it('keeps delete disabled until the confirm word is typed', () => {
    render(<DeleteAccountSection />);
    const btn = screen.getByRole('button', { name: /delete my account/i });
    expect(btn).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/type/i), { target: { value: 'delete' } });
    expect(btn).not.toBeDisabled(); // case-insensitive match
  });

  it('files the request and shows the started state on success', async () => {
    requestErasure.mockResolvedValue({ data: { requestId: 1, status: 'pending' }, error: null });
    render(<DeleteAccountSection />);
    fireEvent.change(screen.getByLabelText(/type/i), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /delete my account/i }));
    await waitFor(() => expect(screen.getByText(/your erasure has started/i)).toBeInTheDocument());
    expect(requestErasure).toHaveBeenCalledTimes(1);
  });

  it('surfaces the block reason without signing out', async () => {
    requestErasure.mockResolvedValue({
      data: null,
      error: new Error('Transfer ownership or delete these workspaces first: Rivertown Arts.'),
    });
    render(<DeleteAccountSection />);
    fireEvent.change(screen.getByLabelText(/type/i), { target: { value: 'DELETE' } });
    fireEvent.click(screen.getByRole('button', { name: /delete my account/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/transfer ownership/i));
    expect(screen.queryByText(/your erasure has started/i)).not.toBeInTheDocument();
    expect(signOut).not.toHaveBeenCalled();
  });
});
