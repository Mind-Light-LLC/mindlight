import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

import { GlassSheet } from './GlassSheet';
import glassStyles from './glass.module.css';

function Sheet(props: { open?: boolean; onClose?: () => void; side?: 'right' | 'bottom' }) {
  return (
    <GlassSheet
      open={props.open ?? true}
      onClose={props.onClose ?? (() => {})}
      aria-label="Program facts"
      side={props.side}
      data-testid="sheet-root"
    >
      <button type="button">First action</button>
      <button type="button">Second action</button>
    </GlassSheet>
  );
}

describe('GlassSheet', () => {
  it('renders nothing while closed', () => {
    render(<Sheet open={false} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders an aria-modal dialog on the overlay tier with an accessible name', () => {
    render(<Sheet />);
    const dialog = screen.getByRole('dialog', { name: 'Program facts' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveClass(glassStyles.overlay);
    expect(dialog).toHaveAttribute('data-glass-tier', 'overlay');
    expect(dialog).toHaveAttribute('data-glass-sheet-side', 'right');
  });

  it('supports the bottom side', () => {
    render(<Sheet side="bottom" />);
    expect(screen.getByRole('dialog')).toHaveAttribute('data-glass-sheet-side', 'bottom');
  });

  it('moves focus into the sheet on open', () => {
    render(<Sheet />);
    expect(screen.getByRole('button', { name: 'First action' })).toHaveFocus();
  });

  it('closes on Escape', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Sheet onClose={onClose} />);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on scrim click but not on panel click', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Sheet onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'First action' }));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('glass-sheet-scrim'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('traps Tab focus inside the sheet', async () => {
    const user = userEvent.setup();
    render(<Sheet />);
    const first = screen.getByRole('button', { name: 'First action' });
    const second = screen.getByRole('button', { name: 'Second action' });
    expect(first).toHaveFocus();
    await user.tab();
    expect(second).toHaveFocus();
    await user.tab();
    expect(first).toHaveFocus();
    await user.tab({ shift: true });
    expect(second).toHaveFocus();
  });

  it('returns focus to the opener on close', async () => {
    function Harness() {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open sheet
          </button>
          <GlassSheet open={open} onClose={() => setOpen(false)} aria-label="Sheet">
            <button type="button" onClick={() => setOpen(false)}>
              Close
            </button>
          </GlassSheet>
        </>
      );
    }
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Open sheet' });
    await user.click(opener);
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(opener).toHaveFocus();
  });
});
