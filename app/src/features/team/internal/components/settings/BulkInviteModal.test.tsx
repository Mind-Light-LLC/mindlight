/**
 * Regression: a refused invitation must never read as a sent one.
 *
 * `teamApi.sendInvitation` RESOLVES with `{ data: null, error }` when the edge
 * function fails; it does not throw. This modal used to `await` it inside a
 * try/catch, discard the return value, and increment its success counter
 * unconditionally, so the catch block was dead for every server-side refusal.
 * An ED invited her founder three times on a live call and was told
 * "Successfully invited 1 member(s)!" each time while nothing was mailed.
 */
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

import { BulkInviteModal } from './BulkInviteModal';

vi.mock('@api', () => ({
  teamApi: { sendInvitation: vi.fn() },
}));
vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));
// The receipt door (DR-007), mocked at the module boundary so the assertions are
// about which receipt the surface asks for, not how Toast.tsx paints it.
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));

import { teamApi } from '@api';

const sendInvitation = teamApi.sendInvitation as unknown as ReturnType<typeof vi.fn>;

function renderModal(onClose = vi.fn()) {
  return render(
    <BulkInviteModal
      isOpen
      onClose={onClose}
      nonprofitId="np-1"
      onRefresh={vi.fn()}
      currentUserRole="executive_director"
    />,
  );
}

function typeEmailsAndSubmit(value: string) {
  fireEvent.change(screen.getByPlaceholderText(/allpeoples\.org/i), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: /send invitations/i }));
}

describe('BulkInviteModal delivery reporting', () => {
  beforeEach(() => vi.clearAllMocks());

  it('reports a refused invitation as a failure, not a success', async () => {
    sendInvitation.mockResolvedValue({
      data: null,
      error: new Error('No invitation email was delivered to founder@example.org'),
    });
    const onClose = vi.fn();
    renderModal(onClose);

    typeEmailsAndSubmit('founder@example.org');

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    const [message] = toast.error.mock.calls[0];
    expect(toast.success).not.toHaveBeenCalled();
    expect(message).toMatch(/No invitations were sent/i);
    expect(message).toMatch(/founder@example\.org/);
    expect(message).not.toMatch(/success/i);
    // The modal stays open on a red result so the failure cannot scroll away.
    expect(onClose).not.toHaveBeenCalled();
  });

  it('reports a partial failure with both counts', async () => {
    sendInvitation
      .mockResolvedValueOnce({ data: { ok: true }, error: null })
      .mockResolvedValueOnce({ data: null, error: new Error('mail provider refused') });
    renderModal();

    typeEmailsAndSubmit('a@example.org, b@example.org');

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    const [message] = toast.error.mock.calls[0];
    expect(toast.success).not.toHaveBeenCalled();
    expect(message).toMatch(/Sent 1 of 2/);
    expect(message).toMatch(/b@example\.org/);
  });

  it('still reports a clean success when every invitation is accepted', async () => {
    sendInvitation.mockResolvedValue({ data: { ok: true }, error: null });
    const onClose = vi.fn();
    renderModal(onClose);

    typeEmailsAndSubmit('a@example.org, b@example.org');

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith('Successfully invited 2 member(s)!'),
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });
});
