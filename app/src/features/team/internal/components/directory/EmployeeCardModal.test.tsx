import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { zIndex } from '@styles/tokens';
import { focusableWithin, resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

vi.mock('@contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u-1' } }) }));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ setDashboardTab: vi.fn() }),
}));
vi.mock('@api', () => ({ teamApi: { updateMember: vi.fn() } }));
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));
vi.mock('./EmployeeWorkspaceAccessSection', () => ({
  EmployeeWorkspaceAccessSection: () => <div data-testid="workspace-access-section" />,
}));
vi.mock('./employee-card-modal/EmployeeProfileSummary', () => ({
  EmployeeProfileSummary: ({ handleEditProfile }: { handleEditProfile: () => void }) => (
    <button type="button" onClick={handleEditProfile}>
      Edit profile
    </button>
  ),
}));
vi.mock('./employee-card-modal/EmployeeDetailsGrid', () => ({ EmployeeDetailsGrid: () => null }));
vi.mock('./employee-card-modal/EmployeeStatusControl', () => ({
  EmployeeStatusControl: () => <div data-testid="status-control" />,
}));

import EmployeeCardModal from './EmployeeCardModal';

/** The teammate card on the Modal contract (D1.1c). */

const member = {
  id: 'm-1',
  profile_id: 'u-2',
  role: 'staff',
  status: 'active',
  profiles: { full_name: 'Ada Lovelace' },
};

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

function renderModal(onClose = vi.fn()) {
  const utils = render(
    <EmployeeCardModal isOpen onClose={onClose} member={member} isOwner onRefresh={vi.fn()} />,
  );
  return { ...utils, onClose };
}

describe('EmployeeCardModal contract', () => {
  it('renders nothing while closed or without a member', () => {
    render(<EmployeeCardModal isOpen={false} onClose={vi.fn()} member={member} isOwner />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    render(<EmployeeCardModal isOpen onClose={vi.fn()} member={null} isOwner />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a dialog named for the member, portalled to the body on the modal rung, focused on its first control', () => {
    const { container } = renderModal();
    const dialog = screen.getByRole('dialog', { name: 'Ada Lovelace' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(focusableWithin(dialog)[0]).toHaveFocus();
  });

  it('closes on Escape and on the scrim', () => {
    const { onClose } = renderModal();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('employee-card-scrim'));
    expect(onClose).toHaveBeenCalledTimes(2);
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
            Open card
          </button>
          <EmployeeCardModal isOpen={open} onClose={() => setOpen(false)} member={member} isOwner />
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Open card' });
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

describe('EmployeeCardModal on a roster entry (prod shape: pending, no profile)', () => {
  const rosterMember = {
    id: 't-roster-1',
    profile_id: null,
    role: 'staff',
    status: 'pending',
    roster_source: 'public_staff_page',
    full_name: 'Listed Person',
    job_title: 'Program Staff',
    profiles: null,
  };

  it('is named from the team row and offers no access editor or status toggle', () => {
    render(
      <EmployeeCardModal
        isOpen
        onClose={vi.fn()}
        member={rosterMember}
        isOwner
        onRefresh={vi.fn()}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Listed Person' })).toBeInTheDocument();
    expect(screen.queryByTestId('workspace-access-section')).not.toBeInTheDocument();
    expect(screen.queryByTestId('status-control')).not.toBeInTheDocument();
    expect(screen.getByTestId('employee-card-not-invited')).toHaveTextContent(
      'Not in the workspace yet',
    );
  });

  it('still shows both for a member with an account', () => {
    renderModal();
    expect(screen.getByTestId('workspace-access-section')).toBeInTheDocument();
    expect(screen.getByTestId('status-control')).toBeInTheDocument();
    expect(screen.queryByTestId('employee-card-not-invited')).not.toBeInTheDocument();
  });
});
