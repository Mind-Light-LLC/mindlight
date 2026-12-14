import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import TrialExpiredModal from './TrialExpiredModal';
import { zIndex } from '@styles/tokens';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';

const navigate = vi.fn();
vi.mock('react-router', () => ({ useNavigate: () => navigate }));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({ isAdminOrFounder: true }),
}));

/** The trial-expired wall on the Modal contract (D1.1a). */

beforeEach(() => resetOverlayRuntime());
afterEach(() => resetOverlayRuntime());

describe('TrialExpiredModal contract', () => {
  it('renders nothing while closed', () => {
    render(<TrialExpiredModal isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a labelled modal dialog portalled to the body on the modal rung', () => {
    const { container } = render(<TrialExpiredModal isOpen onClose={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: /Your Pro Trial/ });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(container.contains(dialog)).toBe(false);
    expect(Number((dialog.parentElement as HTMLElement).style.zIndex)).toBe(zIndex.modal);
    expect(dialog).toHaveFocus();
  });

  it('closes on Escape', () => {
    const onClose = vi.fn();
    render(<TrialExpiredModal isOpen onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the dialog', () => {
    render(<TrialExpiredModal isOpen onClose={vi.fn()} />);
    const buttons = screen.getAllByRole('button');
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    last.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('routes an admin to billing and closes', () => {
    const onClose = vi.fn();
    render(<TrialExpiredModal isOpen onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: /Activate Mind Light Pro/ }));
    expect(navigate).toHaveBeenCalledWith('/dashboard/billing');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
