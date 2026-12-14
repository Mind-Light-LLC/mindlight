import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));
vi.mock('@components/ui/CustomSelect', () => ({
  default: ({ children, value, onChange }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
    <select aria-label="Base Role Setup" value={value} onChange={onChange}>
      {children}
    </select>
  ),
}));
vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));
vi.mock('@lib/inviteFailure', () => ({ describeInviteFailure: () => 'failed' }));
vi.mock('@api', () => ({ teamApi: { sendInvitation: vi.fn() } }));

import { BulkInviteModal } from './BulkInviteModal';

/**
 * The bulk invite dialog on the Modal contract (D1.1c). The modal's own suite
 * (`BulkInviteModal.test.tsx`) covers the invitation outcomes; this one covers
 * the dismissal contract.
 */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(onClose = vi.fn()) {
  const utils = render(
    <BulkInviteModal
      isOpen
      onClose={onClose}
      nonprofitId="org-1"
      onRefresh={vi.fn()}
      currentUserRole="admin"
    />,
  );
  return { ...utils, onClose };
}

describe('BulkInviteModal contract', () => {
  it('renders nothing while closed', () => {
    render(
      <BulkInviteModal
        isOpen={false}
        onClose={vi.fn()}
        nonprofitId="org-1"
        onRefresh={vi.fn()}
        currentUserRole="admin"
      />,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung, focused on the address field', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Bulk Invite Team Members' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(screen.getByRole('textbox', { name: 'Email Addresses' })).toHaveFocus();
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
            Bulk invite
          </button>
          <BulkInviteModal
            isOpen={open}
            onClose={() => setOpen(false)}
            nonprofitId="org-1"
            onRefresh={vi.fn()}
            currentUserRole="admin"
          />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Bulk invite' });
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
