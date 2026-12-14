import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import TeamInviteModal from './TeamInviteModal';

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ userRole: 'admin', teamMemberCapabilities: [] }),
}));

vi.mock('@api', () => ({
  teamApi: { sendInvitation: vi.fn() },
}));

// The receipt door (DR-007), mocked at the module boundary.
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

describe('TeamInviteModal', () => {
  it('portals the dialog to document.body so a stacking context cannot hide it', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    render(<TeamInviteModal isOpen onClose={vi.fn()} nonprofitId="org-1" />, { container: host });
    const dialog = screen.getByTestId('team-invite-modal');
    expect(dialog.parentElement).toBe(document.body);
    expect(host.contains(dialog)).toBe(false);
    host.remove();
  });
});

/** The invite dialog on the Modal contract (D1.1c). */
describe('TeamInviteModal contract', () => {
  it('is a labelled modal dialog on the modal rung, focused on the email field', () => {
    render(<TeamInviteModal isOpen onClose={vi.fn()} nonprofitId="org-1" />);
    const dialog = screen.getByRole('dialog', { name: 'Invite Team Member' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(Number(screen.getByTestId('team-invite-modal').style.zIndex)).toBe(zIndex.modal);
    expect(screen.getByRole('textbox', { name: 'Email Address' })).toHaveFocus();
  });

  it('closes on Escape and on the scrim, but not on a press inside the card', () => {
    const onClose = vi.fn();
    render(<TeamInviteModal isOpen onClose={onClose} nonprofitId="org-1" />);
    fireEvent.mouseDown(screen.getByRole('textbox', { name: 'Email Address' }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.mouseDown(screen.getByTestId('team-invite-modal'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('keeps Tab inside the dialog', () => {
    render(<TeamInviteModal isOpen onClose={vi.fn()} nonprofitId="org-1" />);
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
            Invite
          </button>
          <TeamInviteModal isOpen={open} onClose={() => setOpen(false)} nonprofitId="org-1" />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Invite' });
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
