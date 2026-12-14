import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import VolunteerInviteModal from './VolunteerInviteModal';

const sendInvitation = vi.fn();
const apiInvoke = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();

vi.mock('@api', () => ({
  api: {
    query: vi.fn(),
    invoke: (...args: unknown[]) => apiInvoke(...args),
  },
  teamApi: {
    sendInvitation: (...args: unknown[]) => sendInvitation(...args),
  },
}));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: toastSuccess, error: toastError }),
}));

/** The volunteer invite dialog on the Modal contract (D1.1c). */

beforeEach(() => {
  resetOverlayRuntime();
  sendInvitation.mockReset();
  apiInvoke.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
});
afterEach(() => resetOverlayRuntime());

function renderModal(onClose = vi.fn()) {
  const utils = render(
    <VolunteerInviteModal isOpen onClose={onClose} nonprofitId="org-1" onInviteSent={vi.fn()} />,
  );
  return { ...utils, onClose };
}

describe('VolunteerInviteModal contract', () => {
  it('renders nothing while closed', () => {
    render(
      <VolunteerInviteModal
        isOpen={false}
        onClose={vi.fn()}
        nonprofitId="org-1"
        onInviteSent={vi.fn()}
      />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung, focused on the email field', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Invite Volunteer' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(screen.getByRole('textbox', { name: 'Volunteer Email' })).toHaveFocus();
  });

  it('closes on Escape', () => {
    const { onClose } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the dialog', () => {
    renderModal();
    const items = focusableWithin(screen.getByRole('dialog'));
    const first = items[0];
    const last = items[items.length - 1];
    expect(items.length).toBeGreaterThan(1);
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('returns focus to the opener on close', async () => {
    function Host() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Invite volunteer
          </button>
          <VolunteerInviteModal
            isOpen={open}
            onClose={() => setOpen(false)}
            nonprofitId="org-1"
            onInviteSent={vi.fn()}
          />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Invite volunteer' });
    opener.focus();
    await act(async () => {
      fireEvent.click(opener);
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => {
      fireEvent.keyDown(document, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

/**
 * The write, which until 2026-09-03 could not succeed and said it had.
 *
 * The old path inserted into `nonprofit_volunteers`, whose live shape is
 * `user_id uuid NOT NULL` with no default under a single INSERT policy of
 * `WITH CHECK (user_id = auth.uid())`. An administrator inviting somebody else
 * satisfies neither, the table holds 0 rows, and the catch block toasted
 * "Invite sent" over every refusal.
 */
describe('VolunteerInviteModal invitation', () => {
  async function submit(email = 'vol@example.org') {
    render(
      <VolunteerInviteModal isOpen onClose={vi.fn()} nonprofitId="org-1" onInviteSent={vi.fn()} />,
    );
    fireEvent.change(screen.getByPlaceholderText(/volunteer@example/i), {
      target: { value: email },
    });
    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: /send invitation/i }));
    });
  }

  it('invites through the path that actually mails, as a volunteer', async () => {
    sendInvitation.mockResolvedValue({ data: { ok: true }, error: null });
    await submit();
    expect(sendInvitation).toHaveBeenCalledWith({
      nonprofit_id: 'org-1',
      email: 'vol@example.org',
      role: 'volunteer',
    });
  });

  it('reports a refusal with the reason, and does not claim an invitation was sent', async () => {
    sendInvitation.mockResolvedValue({ data: null, error: { message: 'Unsupported team role' } });
    const onInviteSent = vi.fn();
    render(
      <VolunteerInviteModal
        isOpen
        onClose={vi.fn()}
        nonprofitId="org-1"
        onInviteSent={onInviteSent}
      />,
    );
    fireEvent.change(screen.getByPlaceholderText(/volunteer@example/i), {
      target: { value: 'vol@example.org' },
    });
    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: /send invitation/i }));
    });
    expect(toastError).toHaveBeenCalledWith(expect.stringContaining('Unsupported team role'));
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(onInviteSent).not.toHaveBeenCalled();
  });

  it('acknowledges a real send', async () => {
    sendInvitation.mockResolvedValue({ data: { ok: true }, error: null });
    await submit();
    expect(toastSuccess).toHaveBeenCalledWith(expect.stringContaining('vol@example.org'));
    expect(toastError).not.toHaveBeenCalled();
  });

  it('offers no tab picker, because nothing on this path consumes one', () => {
    render(
      <VolunteerInviteModal isOpen onClose={vi.fn()} nonprofitId="org-1" onInviteSent={vi.fn()} />,
    );
    expect(screen.queryByText(/allowed tabs/i)).toBeNull();
  });

  it('sends a first-contact iMessage/SMS volunteer invite after consent attestation', async () => {
    apiInvoke.mockResolvedValue({
      data: { ok: true, status: 'executed', phone: '+15105550199', channelUsed: 'imessage' },
      error: null,
    });
    const onInviteSent = vi.fn();
    render(
      <VolunteerInviteModal
        isOpen
        onClose={vi.fn()}
        nonprofitId="org-1"
        onInviteSent={onInviteSent}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Text / iMessage' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Volunteer First Name' }), {
      target: { value: 'Alex' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Volunteer Mobile Number' }), {
      target: { value: '510-555-0199' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'Shift or Role Note' }), {
      target: { value: 'Saturday pantry shift' },
    });
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Organization has permission to text this recipient' }),
    );

    await act(async () => {
      fireEvent.submit(screen.getByRole('button', { name: /send invitation/i }));
    });

    expect(apiInvoke).toHaveBeenCalledWith('phil', {
      action: 'phone-invite-stage',
      nonprofitId: 'org-1',
      phone: '510-555-0199',
      firstName: 'Alex',
      role: 'volunteer',
      shiftNote: 'Saturday pantry shift',
      consentConfirmed: true,
      sendNow: true,
    });
    expect(toastSuccess).toHaveBeenCalledWith(expect.stringContaining('+15105550199'));
    expect(onInviteSent).toHaveBeenCalledWith('+15105550199');
  });
});
